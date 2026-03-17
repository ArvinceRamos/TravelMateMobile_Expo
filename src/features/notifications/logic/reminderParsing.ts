import {
  addDays,
  isPastTrip,
  localDateISOFromMs,
  parseISODateToLocalMidnight,
  parseTimeOnDateMs,
} from '../../../core/logic/dateTime';

export type ReminderItem = {
  whenMs: number;
  timeLabel: string | null;
  endLabel: string | null;
  label: string;
  dayNum?: number;
  period?: string;
};

export type NormalizedNotification = {
  id: string;
  sourceItineraryId: string;
  itineraryId: string;
  title: string;
  body: string;
  label: string;
  type: string;
  whenMs: number | null;
  scheduledDateTimeMs: number | null;
  timeLabel: string | null;
  endLabel: string | null;
  dayNum: number | null;
  read: boolean;
  done: boolean;
  deleted: boolean;
  createdAtMs: number | null;
  readAtMs: number | null;
  doneAtMs: number | null;
  deletedAtMs: number | null;
};

export function cleanLine(rawLine: string | null | undefined): string {
  return String(rawLine || '')
    .replace(/^\s*[-*•]\s+/, '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseTimeRangeLine(line: string | null | undefined): { start: string; end: string; label: string } | null {
  const value = cleanLine(line);
  if (!value) return null;

  const match = value.match(
    /^(\d{1,2}:\d{2}\s*(?:AM|PM)?)\s*(?:–|-|to)\s*(\d{1,2}:\d{2}\s*(?:AM|PM)?)\s*(?:[:\-–—]\s*)?(.*)$/i,
  );
  if (!match) return null;

  const start = String(match[1] || '').trim();
  const end = String(match[2] || '').trim();
  const label = String(match[3] || '').trim();
  if (!label) return null;

  return { start, end, label };
}

function extractTimedItems(text = '', baseDate: Date | null = null): ReminderItem[] {
  const items: ReminderItem[] = [];

  for (const rawLine of String(text || '').split('\n')) {
    const parsed = parseTimeRangeLine(rawLine);
    if (!parsed) continue;

    const whenMs = parseTimeOnDateMs(parsed.start, baseDate);
    if (!whenMs) continue;

    items.push({
      whenMs,
      timeLabel: parsed.start,
      endLabel: parsed.end,
      label: parsed.label,
    });
  }

  items.sort((a, b) => a.whenMs - b.whenMs);
  return items;
}

export function extractTimedItemsByDay(text = '', tripStartISO: string | null = null): ReminderItem[] {
  const source = String(text || '');
  const base = tripStartISO ? parseISODateToLocalMidnight(tripStartISO) : null;
  if (!base) return extractTimedItems(source, null);

  const lines = source.split('\n');
  const sections: Array<{ dayNum: number; lines: string[] }> = [];
  let current = { dayNum: 1, lines: [] as string[] };

  for (const line of lines) {
    const match = line.match(/^\s*(?:#{1,6}\s*)?Day\s*(\d+)\b/i);
    if (match) {
      if (current.lines.length) sections.push(current);
      current = { dayNum: Math.max(1, Number(match[1] || 1)), lines: [] };
      continue;
    }
    current.lines.push(line);
  }
  if (current.lines.length) sections.push(current);
  if (!sections.length) sections.push({ dayNum: 1, lines });

  const output: ReminderItem[] = [];
  for (const section of sections) {
    const dayIndex = Math.max(0, (section.dayNum || 1) - 1);
    const dayDate = addDays(base, dayIndex);
    const items = extractTimedItems(section.lines.join('\n'), dayDate);
    output.push(...items.map((item) => ({ ...item, dayNum: section.dayNum })));
  }

  output.sort((a, b) => a.whenMs - b.whenMs);
  return output;
}

function extractPeriodItems(
  dayText = '',
  baseDate: Date | null = null,
  periodTimes: Record<string, string> | null = null,
): ReminderItem[] {
  const config = periodTimes || { morning: '09:00', afternoon: '14:00', evening: '19:00' };
  const output: ReminderItem[] = [];

  for (const rawLine of String(dayText || '').split('\n')) {
    const line = String(rawLine || '').trim();
    if (!line) continue;

    const match = line.match(/^\s*(Morning|Afternoon|Evening)\b\s*[:\-–]?\s*(.*)$/i);
    if (!match) continue;

    const period = String(match[1] || '').toLowerCase();
    const rest = String(match[2] || '').trim();
    const hhmm = config[period] || (period === 'morning' ? '09:00' : period === 'afternoon' ? '14:00' : '19:00');

    const whenMs = parseTimeOnDateMs(hhmm, baseDate);
    if (!whenMs) continue;

    output.push({
      whenMs,
      timeLabel: `${period[0].toUpperCase()}${period.slice(1)}`,
      endLabel: null,
      label: rest || `${period[0].toUpperCase()}${period.slice(1)} plan`,
      period,
    });
  }

  output.sort((a, b) => a.whenMs - b.whenMs);
  return output;
}

export function extractPeriodItemsByDay(
  text = '',
  tripStartISO: string | null = null,
  periodTimes: Record<string, string> | null = null,
): ReminderItem[] {
  const source = String(text || '');
  const base = tripStartISO ? parseISODateToLocalMidnight(tripStartISO) : null;
  if (!base) return extractPeriodItems(source, null, periodTimes);

  const lines = source.split('\n');
  const sections: Array<{ dayNum: number; lines: string[] }> = [];
  let current = { dayNum: 1, lines: [] as string[] };

  for (const line of lines) {
    const match = line.match(/^\s*(?:#{1,6}\s*)?Day\s*(\d+)\b/i);
    if (match) {
      if (current.lines.length) sections.push(current);
      current = { dayNum: Math.max(1, Number(match[1] || 1)), lines: [] };
      continue;
    }
    current.lines.push(line);
  }
  if (current.lines.length) sections.push(current);
  if (!sections.length) sections.push({ dayNum: 1, lines });

  const output: ReminderItem[] = [];
  for (const section of sections) {
    const dayIndex = Math.max(0, (section.dayNum || 1) - 1);
    const dayDate = addDays(base, dayIndex);
    const items = extractPeriodItems(section.lines.join('\n'), dayDate, periodTimes);
    output.push(...items.map((item) => ({ ...item, dayNum: section.dayNum })));
  }

  output.sort((a, b) => a.whenMs - b.whenMs);
  return output;
}

export function normalizeNotificationDoc(id: string, data: Record<string, unknown> | null | undefined): NormalizedNotification {
  const record = data || {};
  const whenMs = (record.scheduledDateTimeMs as number | undefined) ?? (record.whenMs as number | undefined) ?? (record.createdAtMs as number | undefined) ?? null;

  const itineraryId =
    (record.itineraryId as string | undefined) ||
    (record.sourceItineraryId as string | undefined) ||
    (record.itineraryID as string | undefined) ||
    null;

  const itineraryTitle = (record.itineraryTitle as string | undefined) || (record.title as string | undefined) || null;
  const body =
    (record.body as string | undefined) ||
    (record.label as string | undefined) ||
    (record.message as string | undefined) ||
    '';

  return {
    id,
    sourceItineraryId: itineraryId || '__unknown',
    itineraryId: itineraryId || '__unknown',
    title: itineraryTitle || 'Reminder',
    body,
    label: (record.label as string | undefined) || '',
    type: (record.type as string | undefined) || 'time-based',
    whenMs: (record.whenMs as number | undefined) ?? whenMs,
    scheduledDateTimeMs: (record.scheduledDateTimeMs as number | undefined) ?? whenMs,
    timeLabel: (record.timeLabel as string | undefined) || null,
    endLabel: (record.endLabel as string | undefined) || null,
    dayNum: typeof record.dayNum === 'number' ? record.dayNum : null,
    read: !!record.read,
    done: !!record.done,
    deleted: !!record.deleted,
    createdAtMs: (record.createdAtMs as number | undefined) ?? null,
    readAtMs: (record.readAtMs as number | undefined) ?? null,
    doneAtMs: (record.doneAtMs as number | undefined) ?? null,
    deletedAtMs: (record.deletedAtMs as number | undefined) ?? null,
  };
}

export function hashShort(value: string | null | undefined): string {
  let hash = 2166136261;
  const text = String(value || '');
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).slice(0, 6);
}

export function buildNotificationId(itineraryId: string | null | undefined, whenMs: number | null | undefined, label: string | null | undefined): string {
  const base = `${itineraryId || 'it'}_${whenMs || 0}_${hashShort(label)}`;
  return base.slice(0, 120);
}

export function isDueNow(notification: { scheduledDateTimeMs?: number | null; whenMs?: number | null } | null | undefined, now: number): boolean {
  const when = notification?.scheduledDateTimeMs ?? notification?.whenMs ?? null;
  if (typeof when !== 'number') return false;
  return when <= now;
}

export { isPastTrip, localDateISOFromMs, parseISODateToLocalMidnight, parseTimeOnDateMs };