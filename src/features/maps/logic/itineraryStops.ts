function cleanLine(line = ''): string {
  return String(line || '')
    .replace(/\*\*/g, '')
    .replace(/^\s*[-*•]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function looksLikeDayHeader(line = ''): boolean {
  return /^\s*(?:#{1,6}\s*)?Day\s+(\d+)\b/i.test(String(line || ''));
}

function extractDayNumber(line = ''): number | null {
  const match = String(line || '').match(/^\s*(?:#{1,6}\s*)?Day\s+(\d+)\b/i);
  return match ? Number(match[1]) : null;
}

function stripLeadingTime(line = ''): string {
  return String(line || '')
    .replace(/^\s*\d{1,2}:\d{2}\s*(?:AM|PM)?\s*(?:–|-|to)\s*\d{1,2}:\d{2}\s*(?:AM|PM)?\s*(?:[:\-–—]\s*)?/i, '')
    .replace(/^\s*(Morning|Afternoon|Evening|Night)\s*[:\-–—]?\s*/i, '')
    .trim();
}

function splitCandidates(text = ''): string[] {
  return String(text || '')
    .split(/,|•|\||\bthen\b|\band then\b/gi)
    .map((part) => cleanLine(part))
    .filter(Boolean);
}

function normalizeCandidate(text = ''): string {
  let value = cleanLine(text);
  value = stripLeadingTime(value);

  value = value
    .replace(/^(visit|go to|head to|stop at|explore|check out|travel to|walk to|ride to)\s+/i, '')
    .replace(/\s+\(.*?\)\s*$/g, '')
    .replace(/\s+-\s+.*$/g, '')
    .trim();

  if (!value || value.length < 4) return '';

  const badPatterns = [
    /^breakfast$/i,
    /^lunch$/i,
    /^dinner$/i,
    /^free time$/i,
    /^shopping$/i,
    /^travel\b/i,
    /^travel to\b/i,
    /^travel back\b/i,
    /^commute\b/i,
    /^ride\b/i,
    /^walk\b/i,
    /^drive\b/i,
    /^transfer\b/i,
    /^go home\b/i,
    /^back home\b/i,
    /^rest\b/i,
    /^rest at\b/i,
    /^arrival\b/i,
    /^arrive\b/i,
    /^departure\b/i,
    /\btransfer\b/i,
    /\bairport\b/i,
    /\bterminal\b/i,
    /\bport\b/i,
    /^hotel check-?in$/i,
    /^check-?in$/i,
    /^check-?out$/i,
    /^explore\b/i,
  ];

  if (badPatterns.some((regex) => regex.test(value))) return '';

  const wordCount = value.split(' ').filter(Boolean).length;
  if (wordCount > 14) return '';

  return value;
}

export type ParsedItineraryStops = {
  days: Array<{ day: number; candidates: string[] }>;
  all: string[];
  detectedDays: number;
};

export function parseItineraryStops(text = ''): ParsedItineraryStops {
  const source = String(text || '');
  if (!source.trim()) return { days: [], all: [], detectedDays: 0 };

  const lines = source.split('\n');
  const sections: Array<{ day: number; lines: string[] }> = [];
  let current = { day: 1, lines: [] as string[] };
  let sawExplicitDay = false;

  for (const raw of lines) {
    const line = cleanLine(raw);
    if (!line) continue;

    if (looksLikeDayHeader(line)) {
      sawExplicitDay = true;
      if (current.lines.length) sections.push(current);
      current = { day: extractDayNumber(line) || 1, lines: [] };
      continue;
    }

    current.lines.push(line);
  }

  if (current.lines.length) sections.push(current);

  if (!sawExplicitDay) {
    sections.length = 0;
    sections.push({ day: 1, lines: lines.map(cleanLine).filter(Boolean) });
  }

  const mergedByDay = new Map<number, string[]>();
  for (const section of sections) {
    const day = Number(section.day) || 1;
    const collected = mergedByDay.get(day) || [];

    for (const line of section.lines) {
      const stripped = stripLeadingTime(line);
      const parts = splitCandidates(stripped);
      const normalizedParts = parts.map((part) => normalizeCandidate(part)).filter(Boolean);

      const best = normalizedParts.sort((a, b) => {
        const wordCountA = a.split(' ').length;
        const wordCountB = b.split(' ').length;

        const score = (value: string, wordCount: number): number => {
          const lower = value.toLowerCase();
          let result = 0;

          if (wordCount >= 2 && wordCount <= 6) result += 3;
          if (wordCount === 1) result -= 1;
          if (wordCount > 10) result -= 3;
          if (/\b(tour|crawl|stroll|walk|explore|visit)\b/.test(lower)) result -= 2;
          if (/\b(museum|church|basilica|park|fort|restaurant|cafe|lookout|temple)\b/.test(lower)) result += 2;

          return result;
        };

        return score(b, wordCountB) - score(a, wordCountA);
      })[0];

      if (best) collected.push(best);
    }

    mergedByDay.set(day, collected);
  }

  const days = Array.from(mergedByDay.entries())
    .map(([day, candidates]) => ({ day, candidates: [...new Set(candidates)] }))
    .sort((a, b) => a.day - b.day);

  return {
    days,
    all: [...new Set(days.flatMap((day) => day.candidates))],
    detectedDays: days.length,
  };
}