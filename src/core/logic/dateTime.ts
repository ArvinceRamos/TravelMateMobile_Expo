export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function localTodayISO(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    pad2(now.getMonth() + 1),
    pad2(now.getDate()),
  ].join('-');
}

export function localDateISOFromMs(ms: number | null | undefined): string | null {
  try {
    if (typeof ms !== 'number' || !Number.isFinite(ms)) return null;
    const date = new Date(ms);
    return [
      date.getFullYear(),
      pad2(date.getMonth() + 1),
      pad2(date.getDate()),
    ].join('-');
  } catch {
    return null;
  }
}

export function parseISODateToLocalMidnight(iso: string | null | undefined): Date | null {
  const match = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;

  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  date.setHours(0, 0, 0, 0);
  return date;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function toDayMs(iso: string | null | undefined): number | null {
  const date = parseISODateToLocalMidnight(iso);
  return date ? date.getTime() : null;
}

export function isPastTrip(tripEndISO: string | null | undefined): boolean {
  const endMs = toDayMs(tripEndISO);
  if (!endMs) return false;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return endMs < today.getTime();
}

export function parseTimeOnDateMs(hhmm: string | null | undefined, baseDate?: Date | null): number | null {
  const raw = String(hhmm || '').trim();
  if (!raw) return null;

  const match = raw.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!match) return null;

  let hours = Number.parseInt(match[1], 10);
  const minutes = Number.parseInt(match[2], 10);
  const meridiem = String(match[3] || '').toUpperCase();

  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;

  const date = baseDate ? new Date(baseDate) : new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.getTime();
}

export function formatArrivalFromSeconds(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return '';

  const arrival = new Date(Date.now() + seconds * 1000);
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(arrival);
}

export function formatDurationTextFromSeconds(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return '';

  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0 && minutes > 0) return `${hours} hr ${minutes} min`;
  if (hours > 0) return `${hours} hr`;
  return `${minutes} min`;
}

export function shortLabel(text: string | null | undefined, max = 22): string {
  const value = String(text || '').trim();
  if (!value) return '';
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export function computeDaysLabel(tripStartISO: string | null | undefined, tripEndISO: string | null | undefined): string | null {
  try {
    if (!tripStartISO || !tripEndISO) return null;

    const start = new Date(`${tripStartISO}T00:00:00`);
    const end = new Date(`${tripEndISO}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;

    const diff = Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
    const days = Math.max(1, diff + 1);
    return `${days} day${days > 1 ? 's' : ''}`;
  } catch {
    return null;
  }
}