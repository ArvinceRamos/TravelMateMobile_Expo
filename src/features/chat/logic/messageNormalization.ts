export const MAP_JSON_START = '<<<MAP_STOPS_JSON>>>';
export const MAP_JSON_END = '<<<END_MAP_STOPS_JSON>>>';

export type MapAnchor = Record<string, unknown> | null;
export type MapStop = Record<string, unknown>;

export type ExtractMapStopsResult = {
  anchor: MapAnchor;
  mapStops: MapStop[] | null;
  cleanText: string;
};

export type MessageRecordLike = {
  role?: string | null;
  content?: string | null;
};

export type NormalizedMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export function extractMapStopsJson(replyText = ''): ExtractMapStopsResult {
  const text = String(replyText || '');
  const start = text.indexOf(MAP_JSON_START);
  const end = text.indexOf(MAP_JSON_END);

  if (start === -1 || end === -1 || end <= start) {
    return { anchor: null, mapStops: null, cleanText: text };
  }

  const jsonRaw = text.slice(start + MAP_JSON_START.length, end).trim();
  let parsed: Record<string, unknown> | null = null;

  try {
    parsed = JSON.parse(jsonRaw) as Record<string, unknown>;
  } catch {
    parsed = null;
  }

  const cleanText = (text.slice(0, start) + text.slice(end + MAP_JSON_END.length)).trim();
  const anchor = parsed && typeof parsed.anchor === 'object' ? (parsed.anchor as Record<string, unknown>) : null;
  const mapStops = Array.isArray(parsed?.mapStops) ? (parsed?.mapStops as MapStop[]) : null;

  return { anchor, mapStops, cleanText };
}

export function normalizeMessage(message: MessageRecordLike): NormalizedMessage {
  const role = message?.role === 'assistant' ? 'assistant' : 'user';
  const raw = String(message?.content || '');
  const content = role === 'assistant' ? extractMapStopsJson(raw).cleanText : raw;
  return { role, content };
}

export function normalizeMessages(messages: MessageRecordLike[] = []): NormalizedMessage[] {
  return (Array.isArray(messages) ? messages : []).map(normalizeMessage);
}