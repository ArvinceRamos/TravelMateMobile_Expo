export function clampChatTitle(text: string | null | undefined, maxLength = 48): string {
  const value = String(text || '').trim();
  if (!value) return 'New chat';
  return value.length <= maxLength ? value : `${value.slice(0, maxLength)}…`;
}

export function isGreeting(text: string | null | undefined): boolean {
  const value = String(text || '').trim().toLowerCase();
  return ['hi', 'hello', 'hey', 'yo', 'good morning', 'good afternoon', 'good evening'].includes(value);
}

export function isMeaninglessTopic(text: string | null | undefined): boolean {
  const value = String(text || '').trim().toLowerCase();
  if (!value) return true;
  if (isGreeting(value)) return true;
  return ['help', 'travel', 'itinerary', 'plan', 'trip', 'hello there'].includes(value);
}

export type ChatMessageLike = {
  role?: string | null;
  content?: string | null;
};

export function firstMeaningfulUserMessage(history: ChatMessageLike[] = []): string {
  for (const message of Array.isArray(history) ? history : []) {
    if (message?.role !== 'user') continue;
    const content = String(message?.content || '').trim();
    if (!content) continue;
    if (!isMeaninglessTopic(content)) return content;
  }
  return '';
}

export function deriveChatTitle(history: ChatMessageLike[] = [], fallbackText = ''): string {
  const source = firstMeaningfulUserMessage(history) || String(fallbackText || '').trim();
  return clampChatTitle(source);
}