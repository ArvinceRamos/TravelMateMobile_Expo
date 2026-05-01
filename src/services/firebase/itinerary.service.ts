import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  type DocumentData,
} from 'firebase/firestore';
import { db } from '../../config/firebase';
import { extractMapStopsJson, type MapAnchor, type MapStop } from '../../features/chat/logic/messageNormalization';

export type FirestoreItineraryRecord = {
  id: string;
  uid: string;
  chatId: string | null;
  title: string;
  prompt: string;
  text: string;
  tripStart: string | null;
  tripEnd: string | null;
  done: boolean;
  anchor: MapAnchor;
  mapStops: MapStop[] | null;
  createdAt: number;
  updatedAt: number;
};

type SaveItineraryInput = {
  uid: string;
  chatId?: string | null;
  title: string;
  prompt?: string;
  text: string;
  tripStart?: string | null;
  tripEnd?: string | null;
  anchor?: MapAnchor;
  mapStops?: MapStop[] | null;
};

function toMillis(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;

  if (value && typeof value === 'object' && 'toMillis' in (value as { toMillis?: unknown })) {
    const maybeToMillis = (value as { toMillis?: () => number }).toMillis;
    if (typeof maybeToMillis === 'function') {
      try {
        return maybeToMillis();
      } catch {
        return 0;
      }
    }
  }

  return 0;
}

function normalizeItineraryDoc(id: string, data: DocumentData): FirestoreItineraryRecord {
  const rawText = String(data?.text || '').trim();
  const parsed = extractMapStopsJson(rawText);

  const storedAnchor =
    data?.anchor && typeof data.anchor === 'object'
      ? (data.anchor as MapAnchor)
      : null;

  const storedMapStops = Array.isArray(data?.mapStops)
    ? (data.mapStops as MapStop[])
    : null;

  return {
    id,
    uid: String(data?.uid || '').trim(),
    chatId: data?.chatId ? String(data.chatId) : null,
    title: String(data?.title || 'Saved itinerary').trim() || 'Saved itinerary',
    prompt: String(data?.prompt || '').trim(),
    text: parsed.cleanText || rawText,
    tripStart: data?.tripStart ? String(data.tripStart) : null,
    tripEnd: data?.tripEnd ? String(data.tripEnd) : null,
    done: !!data?.done,
    anchor: storedAnchor || parsed.anchor || null,
    mapStops: storedMapStops || parsed.mapStops || null,
    createdAt: toMillis(data?.createdAt) || Number(data?.createdAtMs || 0) || Date.now(),
    updatedAt:
      toMillis(data?.updatedAt) || Number(data?.updatedAtMs || 0) || Number(data?.createdAtMs || 0) || Date.now(),
  };
}

function sortItineraries(rows: FirestoreItineraryRecord[]): FirestoreItineraryRecord[] {
  return [...rows].sort((a, b) => {
    const left = b.updatedAt || b.createdAt || 0;
    const right = a.updatedAt || a.createdAt || 0;
    return left - right;
  });
}

export async function saveItineraryToFirestore(input: SaveItineraryInput): Promise<FirestoreItineraryRecord> {
  const nowMs = Date.now();
  const payload = {
    uid: input.uid,
    chatId: input.chatId ?? null,
    title: String(input.title || 'Saved itinerary').trim() || 'Saved itinerary',
    prompt: String(input.prompt || '').trim(),
    text: String(input.text || '').trim(),
    tripStart: input.tripStart ?? null,
    tripEnd: input.tripEnd ?? null,
    done: false,
    anchor: input.anchor ?? null,
    mapStops: input.mapStops ?? null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  const ref = await addDoc(collection(db, 'itineraries'), payload);

  return {
    id: ref.id,
    uid: payload.uid,
    chatId: payload.chatId,
    title: payload.title,
    prompt: payload.prompt,
    text: payload.text,
    tripStart: payload.tripStart,
    tripEnd: payload.tripEnd,
    done: payload.done,
    anchor: payload.anchor,
    mapStops: payload.mapStops,
    createdAt: nowMs,
    updatedAt: nowMs,
  };
}

export function subscribeToUserItineraries(
  uid: string,
  onRows: (rows: FirestoreItineraryRecord[]) => void,
  onError?: (message: string) => void,
): () => void {
  const itineraryQuery = query(collection(db, 'itineraries'), where('uid', '==', uid));

  return onSnapshot(
    itineraryQuery,
    (snapshot) => {
      const rows = snapshot.docs
        .map((entry) => normalizeItineraryDoc(entry.id, entry.data()))
        .filter((item) => !!item.uid && !!item.text);

      onRows(sortItineraries(rows));
    },
    (error) => {
      onError?.(error instanceof Error ? error.message : 'Unable to load saved itineraries.');
    },
  );
}

export type UpdateItineraryInput = {
  title?: string;
  text?: string;
  tripStart?: string | null;
  tripEnd?: string | null;
  done?: boolean;
};

export async function updateItineraryInFirestore(
  itineraryId: string,
  updates: UpdateItineraryInput,
): Promise<void> {
  const { updateDoc } = await import('firebase/firestore');
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
    updatedAtMs: Date.now(),
  };

  if (updates.title !== undefined) {
    payload.title = String(updates.title || 'Saved itinerary').trim() || 'Saved itinerary';
  }
  if (updates.text !== undefined) {
    payload.text = String(updates.text || '').trim();
  }
  if (updates.tripStart !== undefined) {
    payload.tripStart = updates.tripStart;
  }
  if (updates.tripEnd !== undefined) {
    payload.tripEnd = updates.tripEnd;
  }
  if (updates.done !== undefined) {
    payload.done = !!updates.done;
  }

  await updateDoc(doc(db, 'itineraries', itineraryId), payload);
}

export async function deleteItineraryFromFirestore(itineraryId: string): Promise<void> {
  await deleteDoc(doc(db, 'itineraries', itineraryId));
}