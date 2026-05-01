import AsyncStorage from '@react-native-async-storage/async-storage';

export type QueuedChatRetry = {
  id: string;
  uid: string;
  chatId: string | null;
  prompt: string;
  reason: string;
  createdAt: number;
  updatedAt: number;
  attemptCount: number;
};

const STORAGE_KEY = 'travelmate:chat:offline-retry-queue:v1';
const MAX_QUEUE_ITEMS = 20;

function createQueueId() {
  return `retry_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function asString(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function asNumber(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeQueueItem(value: unknown): QueuedChatRetry | null {
  if (!value || typeof value !== 'object') return null;

  const input = value as Partial<QueuedChatRetry>;
  const uid = asString(input.uid);
  const prompt = asString(input.prompt);
  if (!uid || !prompt) return null;

  const now = Date.now();
  const chatId = asString(input.chatId) || null;

  return {
    id: asString(input.id) || createQueueId(),
    uid,
    chatId,
    prompt,
    reason: asString(input.reason),
    createdAt: asNumber(input.createdAt, now),
    updatedAt: asNumber(input.updatedAt, now),
    attemptCount: asNumber(input.attemptCount, 0),
  };
}

async function readQueue(): Promise<QueuedChatRetry[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map(normalizeQueueItem)
      .filter((item): item is QueuedChatRetry => Boolean(item));
  } catch {
    return [];
  }
}

async function writeQueue(queue: QueuedChatRetry[]) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(queue.slice(0, MAX_QUEUE_ITEMS)));
}

export async function listQueuedChatRetries(uid: string): Promise<QueuedChatRetry[]> {
  const normalizedUid = asString(uid);
  if (!normalizedUid) return [];

  const queue = await readQueue();
  return queue
    .filter((item) => item.uid === normalizedUid)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export async function enqueueChatRetry(input: {
  uid: string;
  chatId: string | null;
  prompt: string;
  reason?: string;
}) {
  const uid = asString(input.uid);
  const prompt = asString(input.prompt);
  if (!uid || !prompt) return null;

  const now = Date.now();
  const queue = await readQueue();
  const chatId = asString(input.chatId) || null;
  const existingIndex = queue.findIndex(
    (item) => item.uid === uid && item.chatId === chatId && item.prompt === prompt,
  );

  if (existingIndex >= 0) {
    const existing = queue[existingIndex];
    const updated: QueuedChatRetry = {
      ...existing,
      reason: asString(input.reason),
      updatedAt: now,
    };
    const nextQueue = [updated, ...queue.filter((_, index) => index !== existingIndex)];
    await writeQueue(nextQueue);
    return updated;
  }

  const entry: QueuedChatRetry = {
    id: createQueueId(),
    uid,
    chatId,
    prompt,
    reason: asString(input.reason),
    createdAt: now,
    updatedAt: now,
    attemptCount: 0,
  };

  await writeQueue([entry, ...queue]);
  return entry;
}

export async function removeQueuedChatRetry(id: string) {
  const normalizedId = asString(id);
  if (!normalizedId) return;

  const queue = await readQueue();
  await writeQueue(queue.filter((item) => item.id !== normalizedId));
}

export async function markQueuedChatRetryAttempt(id: string, reason: string) {
  const normalizedId = asString(id);
  if (!normalizedId) return;

  const now = Date.now();
  const queue = await readQueue();
  await writeQueue(
    queue.map((item) =>
      item.id === normalizedId
        ? {
            ...item,
            reason: asString(reason),
            updatedAt: now,
            attemptCount: item.attemptCount + 1,
          }
        : item,
    ),
  );
}
