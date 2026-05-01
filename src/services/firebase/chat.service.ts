import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type QueryDocumentSnapshot,
  type DocumentData,
  Timestamp,
} from 'firebase/firestore';
import { db } from '../../config/firebase';
import {
  extractMapStopsJson,
  normalizeMessage,
  type MessageRecordLike,
} from '../../features/chat/logic/messageNormalization';
import type { ChatMessage, ChatSession } from '../../store/chat.store';

export const MESSAGE_PAGE_SIZE = 100;

function toMs(value: unknown, fallback: number) {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object' && 'toMillis' in value && typeof value.toMillis === 'function') {
    return value.toMillis();
  }
  return fallback;
}

function mapChat(snapshot: QueryDocumentSnapshot<DocumentData>): ChatSession {
  const data = snapshot.data() || {};
  const updatedAt = toMs(data.updatedAt, Date.now());
  const createdAt = toMs(data.createdAt, updatedAt);

  return {
    id: snapshot.id,
    title: String(data.title || '').trim() || 'New chat',
    createdAt,
    updatedAt,
    lastMessagePreview: String(data.lastMessagePreview || '').trim(),
    titled: Boolean(data.titled),
  };
}

function mapMessage(snapshot: QueryDocumentSnapshot<DocumentData>): ChatMessage {
  const data = snapshot.data() as MessageRecordLike & { createdAt?: unknown };
  const normalized = normalizeMessage(data);

  return {
    id: snapshot.id,
    role: normalized.role,
    content: normalized.content,
    createdAt: toMs((data as { createdAt?: unknown }).createdAt, Date.now()),
  };
}

export async function createChat(uid: string): Promise<string> {
  const ref = await addDoc(collection(db, 'chats'), {
    uid,
    title: 'New chat',
    titled: false,
    lastMessagePreview: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return ref.id;
}

export function subscribeChats(uid: string, cb: (rows: ChatSession[]) => void) {
  const chatsQuery = query(
    collection(db, 'chats'),
    where('uid', '==', uid),
    orderBy('updatedAt', 'desc'),
    limit(50),
  );

  return onSnapshot(
    chatsQuery,
    (snapshot) => {
      cb(snapshot.docs.map(mapChat));
    },
    () => cb([]),
  );
}

export function subscribeMessages(
  chatId: string,
  cb: (rows: ChatMessage[]) => void,
  onDenied?: () => void,
) {
  const messagesQuery = query(
    collection(db, 'chats', chatId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(MESSAGE_PAGE_SIZE),
  );

  return onSnapshot(
    messagesQuery,
    (snapshot) => {
      cb(snapshot.docs.map(mapMessage).reverse());
    },
    (error) => {
      cb([]);
      if (error?.code === 'permission-denied') {
        onDenied?.();
      }
    },
  );
}

export async function fetchOlderMessages(chatId: string, beforeCreatedAt: number): Promise<ChatMessage[]> {
  if (!chatId || !Number.isFinite(beforeCreatedAt)) return [];

  const messagesQuery = query(
    collection(db, 'chats', chatId, 'messages'),
    where('createdAt', '<', Timestamp.fromMillis(beforeCreatedAt)),
    orderBy('createdAt', 'desc'),
    limit(MESSAGE_PAGE_SIZE),
  );

  const snapshot = await getDocs(messagesQuery);
  return snapshot.docs.map(mapMessage).reverse();
}

export async function addMessage(chatId: string, role: 'user' | 'assistant', content: string) {
  const text = String(content || '').trim();
  const cleanText = role === 'assistant' ? extractMapStopsJson(text).cleanText : text;

  await addDoc(collection(db, 'chats', chatId, 'messages'), {
    role,
    content: text,
    createdAt: serverTimestamp(),
  });

  await updateDoc(doc(db, 'chats', chatId), {
    updatedAt: serverTimestamp(),
    lastMessagePreview: cleanText,
  });
}

export async function setChatTitleOnce(chatId: string, title: string) {
  const chatRef = doc(db, 'chats', chatId);
  const snapshot = await getDoc(chatRef);
  if (!snapshot.exists()) return;

  const data = snapshot.data() || {};
  if (data.titled) return;

  await setDoc(
    chatRef,
    {
      title: String(title || '').trim() || 'New chat',
      titled: true,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export async function renameChat(chatId: string, title: string) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) return;

  await updateDoc(doc(db, 'chats', chatId), {
    title: cleanTitle,
    titled: true,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteChat(chatId: string): Promise<void> {
  const { deleteDoc: deleteFirestoreDoc } = await import('firebase/firestore');

  while (true) {
    const messagesQuery = query(
      collection(db, 'chats', chatId, 'messages'),
      limit(300),
    );

    const snapshot = await getDocs(messagesQuery);
    if (snapshot.empty) break;

    await Promise.all(snapshot.docs.map((entry) => deleteFirestoreDoc(entry.ref)));
    if (snapshot.size < 300) break;
  }

  await deleteFirestoreDoc(doc(db, 'chats', chatId));
}