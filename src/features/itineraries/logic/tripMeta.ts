const MONTHS: Record<string, number> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sep: 8,
  sept: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

const GENERIC_DEST_WORDS = new Set([
  'your',
  'my',
  'our',
  'the',
  'a',
  'an',
  'this',
  'that',
  'these',
  'those',
  'time',
  'itinerary',
  'plan',
  'schedule',
  'trip',
  'travel',
  'saved',
]);

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function isoFromParts(year: number, monthIndex: number, day: number): string | null {
  const date = new Date(year, monthIndex, day, 0, 0, 0, 0);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function clampDay(value: string | number): number | null {
  const day = Number(value);
  if (!day || day < 1 || day > 31) return null;
  return day;
}

function normalizeMonthWord(word: string | null | undefined): string {
  return String(word || '')
    .trim()
    .replace(/\.$/, '')
    .toLowerCase();
}

function monthIndexFromWord(word: string | null | undefined): number | null {
  const monthIndex = MONTHS[normalizeMonthWord(word)];
  return monthIndex === undefined ? null : monthIndex;
}

function parseISODateLiteral(value: string | null | undefined): string | null {
  const match = String(value || '').match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || !month || !day) return null;

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function shiftYear(iso: string | null, deltaYears: number): string | null {
  if (!iso) return null;
  const match = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return `${String(Number(match[1]) + deltaYears).padStart(4, '0')}-${match[2]}-${match[3]}`;
}

function chooseBaseYearForTextDates(): { year: number; monthIndex: number } {
  const today = new Date();
  return { year: today.getFullYear(), monthIndex: today.getMonth() };
}

type DateCandidate = {
  iso?: string;
  monthIndex?: number;
  day?: number;
  year?: number | null;
  hasExplicitYear: boolean;
  pos: number;
};

function extractDateCandidates(text = ''): DateCandidate[] {
  const value = String(text || '');
  const results: DateCandidate[] = [];

  const isoRe = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
  for (const match of value.matchAll(isoRe)) {
    const iso = parseISODateLiteral(match[0]);
    if (iso) results.push({ iso, hasExplicitYear: true, pos: match.index ?? 0 });
  }

  const sameMonthRangeRe =
    /\b(January|Jan|February|Feb|March|Mar|April|Apr|May|June|Jun|July|Jul|August|Aug|September|Sep|Sept|October|Oct|November|Nov|December|Dec)\s+(\d{1,2})\s*[–-]\s*(\d{1,2})(?:\s*,?\s*(\d{4}))?\b/gi;
  for (const match of value.matchAll(sameMonthRangeRe)) {
    const monthIndex = monthIndexFromWord(match[1]);
    const dayStart = clampDay(match[2]);
    const dayEnd = clampDay(match[3]);
    if (monthIndex === null || !dayStart || !dayEnd) continue;
    const year = match[4] ? Number(match[4]) : null;
    results.push({ monthIndex, day: dayStart, year, hasExplicitYear: !!year, pos: match.index ?? 0 });
    results.push({ monthIndex, day: dayEnd, year, hasExplicitYear: !!year, pos: (match.index ?? 0) + 1 });
  }

  const fullRangeRe =
    /\b(January|Jan|February|Feb|March|Mar|April|Apr|May|June|Jun|July|Jul|August|Aug|September|Sep|Sept|October|Oct|November|Nov|December|Dec)\s+(\d{1,2})(?:\s*,?\s*(\d{4}))?\s*(?:[–-]|to)\s*(January|Jan|February|Feb|March|Mar|April|Apr|May|June|Jun|July|Jul|August|Aug|September|Sep|Sept|October|Oct|November|Nov|December|Dec)?\s*(\d{1,2})(?:\s*,?\s*(\d{4}))?\b/gi;
  for (const match of value.matchAll(fullRangeRe)) {
    const startMonthIndex = monthIndexFromWord(match[1]);
    const startDay = clampDay(match[2]);
    const startYear = match[3] ? Number(match[3]) : null;
    const endMonthIndex = monthIndexFromWord(match[4] || match[1]);
    const endDay = clampDay(match[5]);
    const endYear = match[6] ? Number(match[6]) : null;
    if (startMonthIndex === null || endMonthIndex === null || !startDay || !endDay) continue;

    results.push({ monthIndex: startMonthIndex, day: startDay, year: startYear, hasExplicitYear: !!startYear, pos: match.index ?? 0 });
    results.push({ monthIndex: endMonthIndex, day: endDay, year: endYear, hasExplicitYear: !!endYear, pos: (match.index ?? 0) + 1 });
  }

  const singleRe =
    /\b(January|Jan|February|Feb|March|Mar|April|Apr|May|June|Jun|July|Jul|August|Aug|September|Sep|Sept|October|Oct|November|Nov|December|Dec)\s+(\d{1,2})(?:\s*,?\s*(\d{4}))?\b/gi;
  for (const match of value.matchAll(singleRe)) {
    const monthIndex = monthIndexFromWord(match[1]);
    const day = clampDay(match[2]);
    if (monthIndex === null || !day) continue;
    const year = match[3] ? Number(match[3]) : null;
    results.push({ monthIndex, day, year, hasExplicitYear: !!year, pos: match.index ?? 0 });
  }

  results.sort((a, b) => a.pos - b.pos);
  return results;
}

function resolveCandidateISOSequence(candidates: DateCandidate[]): Array<{ iso: string; hasExplicitYear: boolean }> {
  if (!Array.isArray(candidates) || !candidates.length) return [];

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const { year: baseYear, monthIndex: currentMonthIndex } = chooseBaseYearForTextDates();

  let runningYear = baseYear;
  let previousMonthIndex: number | null = null;
  const resolved: Array<{ iso: string; hasExplicitYear: boolean }> = [];

  for (const candidate of candidates) {
    if (candidate.iso) {
      resolved.push({ iso: candidate.iso, hasExplicitYear: true });
      const match = candidate.iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (match) {
        runningYear = Number(match[1]);
        previousMonthIndex = Number(match[2]) - 1;
      }
      continue;
    }

    const monthIndex = candidate.monthIndex;
    const day = candidate.day;
    if (monthIndex === undefined || !day) continue;

    if (candidate.year) {
      runningYear = candidate.year;
      previousMonthIndex = monthIndex;
      const iso = isoFromParts(runningYear, monthIndex, day);
      if (iso) resolved.push({ iso, hasExplicitYear: true });
      continue;
    }

    if (previousMonthIndex === null && currentMonthIndex === 11 && monthIndex <= 1) {
      runningYear = baseYear + 1;
    }

    // Only bump the year on a genuine year-end → year-start jump (Nov/Dec → Jan/Feb).
    // Plain regressions like May → Apr are almost always AI typos or out-of-order
    // dates in the source text, NOT a year crossover, and should stay in the same year.
    if (previousMonthIndex !== null && previousMonthIndex >= 10 && monthIndex <= 1) {
      runningYear += 1;
    }

    const iso = isoFromParts(runningYear, monthIndex, day);
    if (iso) resolved.push({ iso, hasExplicitYear: false });
    previousMonthIndex = monthIndex;
  }

  const hasAnyExplicitYear = resolved.some((item) => item.hasExplicitYear);
  if (!hasAnyExplicitYear && resolved.length) {
    const dates = resolved
      .map((item) => new Date(`${item.iso}T00:00:00`))
      .filter((date) => !Number.isNaN(date.getTime()));

    if (dates.length) {
      const latest = new Date(Math.max(...dates.map((date) => date.getTime())));
      const sevenDaysAgo = new Date(today);
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      if (latest.getTime() < sevenDaysAgo.getTime()) {
        return resolved
          .map((item) => ({ ...item, iso: shiftYear(item.iso, 1) }))
          .filter((item): item is { iso: string; hasExplicitYear: boolean } => typeof item.iso === 'string');
      }
    }
  }

  return resolved;
}

function formatDateRangeTitle(destination: string, startISO?: string | null, endISO?: string | null): string {
  const cleanDestination = String(destination || '').trim();
  if (!cleanDestination) return '';
  if (!startISO || !endISO) return cleanDestination;

  const start = new Date(`${startISO}T00:00:00`);
  const end = new Date(`${endISO}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return cleanDestination;

  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  if (sameMonth) {
    const monthName = start.toLocaleString(undefined, { month: 'long' });
    return `${cleanDestination} • ${monthName} ${start.getDate()}–${end.getDate()}`;
  }

  const startMonth = start.toLocaleString(undefined, { month: 'long' });
  const endMonth = end.toLocaleString(undefined, { month: 'long' });
  return `${cleanDestination} • ${startMonth} ${start.getDate()}–${endMonth} ${end.getDate()}`;
}

function cleanDestinationCandidate(raw: string | null | undefined): string | null {
  const value = String(raw || '')
    .replace(/^[^A-Za-z]+/, '')
    .trim();
  if (!value) return null;

  const parts = value.split(/\s+/).filter(Boolean);
  while (parts.length && GENERIC_DEST_WORDS.has(parts[0].toLowerCase())) {
    parts.shift();
  }

  const output = parts.join(' ').trim();
  if (!output) return null;
  if (GENERIC_DEST_WORDS.has(output.toLowerCase())) return null;
  return output;
}

function extractDestination(text = ''): string | null {
  const value = String(text || '');

  let match = value.match(/\b([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,4})\s+itinerary\b/);
  if (match?.[1]) {
    const candidate = cleanDestinationCandidate(match[1]);
    if (candidate) return candidate;
  }

  match =
    value.match(/\b([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,3})\s+(?:\d+\s*[- ]?(?:day|days|night|nights)|\d+d\d+n|\d+d\d+n)\b/i) ||
    value.match(/\b(?:\d+\s*[- ]?(?:day|days|night|nights)|\d+d\d+n)\s+(?:trip\s+to\s+)?([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,3})\b/i);

  if (match?.[1]) {
    const candidate = cleanDestinationCandidate(match[1]);
    if (candidate) return candidate;
  }

  match = value.match(/\bin\s+([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,3})\b/);
  if (match?.[1]) {
    const candidate = cleanDestinationCandidate(match[1]);
    if (candidate) return candidate;
  }

  match = value.match(/\*\*([^*]{3,60})\*\*/);
  if (match?.[1]) {
    const cleaned = match[1].trim().replace(/\b(itinerary|plan|schedule)\b/gi, '').trim();
    const candidate = cleanDestinationCandidate(cleaned);
    if (candidate && candidate.length <= 36) return candidate;
  }

  return null;
}

function extractDateRange(text = ''): { startISO: string | null; endISO: string | null } {
  const candidates = extractDateCandidates(text);
  const resolved = resolveCandidateISOSequence(candidates);
  const isos = resolved.map((item) => item.iso).filter(Boolean);
  if (!isos.length) return { startISO: null, endISO: null };

  const dates = isos
    .map((iso) => ({ iso, date: new Date(`${iso}T00:00:00`) }))
    .filter((item) => !Number.isNaN(item.date.getTime()));
  if (!dates.length) return { startISO: null, endISO: null };

  dates.sort((a, b) => a.date.getTime() - b.date.getTime());
  return { startISO: dates[0].iso, endISO: dates[dates.length - 1].iso };
}

export function extractTripMetaFromText(itineraryText = ''): {
  destination: string | null;
  startISO: string | null;
  endISO: string | null;
} {
  const destination = extractDestination(itineraryText);
  const { startISO, endISO } = extractDateRange(itineraryText);
  return {
    destination: destination || null,
    startISO: startISO || null,
    endISO: endISO || null,
  };
}

export function buildItineraryTitle({
  itineraryText = '',
  tripStartISO = null,
  tripEndISO = null,
}: {
  itineraryText?: string | null;
  tripStartISO?: string | null;
  tripEndISO?: string | null;
} = {}): string | null {
  const meta = extractTripMetaFromText(itineraryText || '');
  const destination = meta.destination || null;
  const startISO = tripStartISO || meta.startISO;
  const endISO = tripEndISO || meta.endISO;

  if (!destination) return null;
  return formatDateRangeTitle(destination, startISO, endISO);
}

export function titleLooksBad(title = ''): boolean {
  const value = String(title || '').trim();
  if (!value) return true;

  const lower = value.toLowerCase();
  if (GENERIC_DEST_WORDS.has(lower)) return true;
  if (/^(saved\s+itinerary|itinerary|plan|travel\s*plan|schedule)$/i.test(value)) return true;
  if (/^(i['’]ll|i will|got it|sure|here['’]s|okay|alright)\b/i.test(value)) return true;
  if (value.length > 60) return true;
  if (!value.includes('•')) return true;
  return false;
}