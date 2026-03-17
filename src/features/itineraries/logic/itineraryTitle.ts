const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function titleCaseWords(text?: string | null): string {
  return String(text || '')
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(' ');
}

function formatMonthDayRangeWithYear(
  tripStartISO?: string | null,
  tripEndISO?: string | null,
): string {
  if (!tripStartISO || !tripEndISO) return '';

  const [startYear, startMonth, startDay] = String(tripStartISO).split('-').map(Number);
  const [endYear, endMonth, endDay] = String(tripEndISO).split('-').map(Number);
  if (!startYear || !startMonth || !startDay || !endYear || !endMonth || !endDay) return '';

  const monthStart = MONTH_NAMES[startMonth - 1] || '';
  const monthEnd = MONTH_NAMES[endMonth - 1] || '';

  if (startYear === endYear) {
    if (startMonth === endMonth) {
      if (startDay === endDay) return `${monthStart} ${startDay}, ${startYear}`;
      return `${monthStart} ${startDay}–${endDay}, ${startYear}`;
    }
    return `${monthStart} ${startDay} – ${monthEnd} ${endDay}, ${startYear}`;
  }

  return `${monthStart} ${startDay}, ${startYear} – ${monthEnd} ${endDay}, ${endYear}`;
}

function daysBetweenInclusive(
  tripStartISO?: string | null,
  tripEndISO?: string | null,
): number | null {
  if (!tripStartISO || !tripEndISO) return null;
  const start = new Date(`${tripStartISO}T00:00:00`);
  const end = new Date(`${tripEndISO}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;

  const diffMs = end.getTime() - start.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
  return diffDays >= 0 ? diffDays + 1 : null;
}

function parsePlaceFromPrompt(prompt?: string | null): string {
  const value = String(prompt || '').trim();
  if (!value) return '';

  const cleaned = value
    .replace(/^make\s+(me\s+)?(a\s+)?/i, '')
    .replace(/^create\s+(me\s+)?(a\s+)?/i, '')
    .replace(/^plan\s+(me\s+)?(a\s+)?/i, '')
    .replace(/\bitinerary\b/i, '')
    .replace(/\btrip\b/i, '')
    .replace(/\btravel\s*plan\b/i, '')
    .trim();

  const left = cleaned.split(':')[0].trim();
  const withoutDays = left
    .replace(/^\d{1,2}\s*[- ]?\s*(day|days|night|nights)\s*/i, '')
    .replace(/^\d{1,2}\s*[- ]?\s*/i, '')
    .trim();

  const plusSplit = withoutDays.split('+')[0].trim();
  const andSplit = plusSplit.split('&')[0].trim();

  const inMatch = andSplit.match(/\bin\s+([A-Za-z][\w-]+(?:\s+[A-Za-z][\w-]+){0,3})/i);
  if (inMatch?.[1]) return titleCaseWords(inMatch[1]);

  const noParen = andSplit.replace(/\([^)]*\)/g, '').trim();
  const base = noParen.split(',')[0].trim();
  const words = base.split(/\s+/).filter(Boolean);
  return titleCaseWords(words.slice(0, 4).join(' ').trim());
}

export function deriveItineraryTitle({
  prompt = '',
  tripStart = null,
  tripEnd = null,
}: {
  prompt?: string | null;
  tripStart?: string | null;
  tripEnd?: string | null;
}): string {
  const place = parsePlaceFromPrompt(prompt) || 'Trip';
  const days = daysBetweenInclusive(tripStart, tripEnd);
  const daysLabel = days ? `${days} ${days === 1 ? 'day' : 'days'}` : '';
  const dateLabel = tripStart && tripEnd ? formatMonthDayRangeWithYear(tripStart, tripEnd) : '';

  return [place, daysLabel, dateLabel].filter(Boolean).join(' • ');
}