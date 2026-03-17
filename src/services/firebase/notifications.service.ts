// src/services/firebase/notifications.service.ts
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { db } from '../../config/firebase';
import {
  computeDaysLabel,
  isPastTrip,
} from '../../core/logic/dateTime';
import {
  buildNotificationId,
  extractPeriodItemsByDay,
  extractTimedItemsByDay,
  normalizeNotificationDoc,
  type NormalizedNotification,
} from '../../features/notifications/logic/reminderParsing';
import type { ReminderRecord, ReminderSourceRecord } from '../../store/notifications.store';

function toMillis(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;

  if (value && typeof value === 'object' && 'toMillis' in (value as { toMillis?: unknown })) {
    const maybe = (value as { toMillis?: () => number }).toMillis;
    if (typeof maybe === 'function') {
      try {
        return maybe();
      } catch {
        return null;
      }
    }
  }

  return null;
}

function normalizeReminderSourceDoc(id: string, data: DocumentData): ReminderSourceRecord {
  return {
    id,
    itineraryId: String(data?.itineraryId || id).trim() || id,
    title: String(data?.title || 'Itinerary').trim() || 'Itinerary',
    daysLabel:
      String(data?.daysLabel || '').trim() ||
      computeDaysLabel(
        data?.tripStartISO ? String(data.tripStartISO) : null,
        data?.tripEndISO ? String(data.tripEndISO) : null,
      ),
    tripStartISO: data?.tripStartISO ? String(data.tripStartISO) : null,
    tripEndISO: data?.tripEndISO ? String(data.tripEndISO) : null,
    itineraryText: String(data?.itineraryText || ''),
    periodTimes:
      data?.periodTimes && typeof data.periodTimes === 'object'
        ? (data.periodTimes as Record<string, string>)
        : null,
    tzOffsetMinutes:
      typeof data?.tzOffsetMinutes === 'number'
        ? data.tzOffsetMinutes
        : Number.isFinite(Number(data?.tzOffsetMinutes))
          ? Number(data?.tzOffsetMinutes)
          : null,
    tzName: data?.tzName ? String(data.tzName) : null,
    enabled: data?.enabled !== false,
    enabledAtMs: (toMillis(data?.enabledAt) ?? Number(data?.enabledAtMs || 0)) || null,
    updatedAtMs: (toMillis(data?.updatedAt) ?? Number(data?.updatedAtMs || 0)) || null,
    disabledAtMs: (toMillis(data?.disabledAt) ?? Number(data?.disabledAtMs || 0)) || null,
  };
}

function normalizeReminderDoc(id: string, data: DocumentData): ReminderRecord {
  const normalized: NormalizedNotification = normalizeNotificationDoc(id, data);

  return {
    id: normalized.id,
    sourceItineraryId: normalized.sourceItineraryId,
    itineraryId: normalized.itineraryId,
    title: normalized.title,
    body: normalized.body,
    label: normalized.label,
    type: normalized.type,
    whenMs: normalized.whenMs,
    scheduledDateTimeMs: normalized.scheduledDateTimeMs,
    timeLabel: normalized.timeLabel,
    endLabel: normalized.endLabel,
    dayNum: normalized.dayNum,
    read: normalized.read,
    done: normalized.done,
    deleted: normalized.deleted,
    createdAtMs: normalized.createdAtMs,
    readAtMs: normalized.readAtMs,
    doneAtMs: normalized.doneAtMs,
    deletedAtMs: normalized.deletedAtMs,
  };
}

export function subscribeToReminderSources(
  uid: string,
  onRows: (rows: ReminderSourceRecord[]) => void,
  onError?: (message: string) => void,
): () => void {
  const sourceQuery = query(collection(db, 'users', uid, 'reminderSources'), orderBy('updatedAtMs', 'desc'), limit(150));

  return onSnapshot(
    sourceQuery,
    (snapshot) => {
      const rows = snapshot.docs
        .map((entry) => normalizeReminderSourceDoc(entry.id, entry.data()))
        .filter((item) => item.enabled !== false);
      onRows(rows);
    },
    (error) => {
      onError?.(error instanceof Error ? error.message : 'Unable to load reminder sources.');
    },
  );
}

export function subscribeToNotificationFeed(
  uid: string,
  onRows: (rows: ReminderRecord[]) => void,
  onError?: (message: string) => void,
): () => void {
  const feedQuery = query(collection(db, 'users', uid, 'notifications'), orderBy('createdAtMs', 'desc'), limit(300));

  return onSnapshot(
    feedQuery,
    (snapshot) => {
      const rows = snapshot.docs
        .map((entry) => normalizeReminderDoc(entry.id, entry.data()))
        .filter((item) => !item.deleted);
      onRows(rows);
    },
    (error) => {
      onError?.(error instanceof Error ? error.message : 'Unable to load notifications.');
    },
  );
}

export async function saveDevicePushToken(uid: string, token: string, platform: string | null = null) {
  const cleanId = token.replace(/:/g, '_').replace(/\./g, '_');

  await setDoc(
    doc(db, 'users', uid, 'pushTokens', cleanId),
    {
      token,
      originalToken: token,
      cleanId,
      platform: platform || null,
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  return { cleanId };
}

type EnableReminderInput = {
  uid: string;
  itineraryId: string;
  sourceTitle: string;
  itineraryText: string;
  tripStartISO: string | null;
  tripEndISO: string | null;
  daysLabel?: string | null;
  periodTimes?: Record<string, string> | null;
};

export async function enableItineraryReminders(input: EnableReminderInput) {
  const itineraryId = String(input.itineraryId || '').trim();
  const tripStartISO = input.tripStartISO ? String(input.tripStartISO) : null;
  const tripEndISO = input.tripEndISO ? String(input.tripEndISO) : null;

  if (!input.uid) return { ok: false as const, reason: 'missing-user' };
  if (!itineraryId) return { ok: false as const, reason: 'missing-itinerary-id' };
  if (!tripStartISO || !tripEndISO) return { ok: false as const, reason: 'missing-dates' };
  if (isPastTrip(tripEndISO)) return { ok: false as const, reason: 'past-date' };

  await setDoc(
    doc(db, 'users', input.uid, 'reminderSources', itineraryId),
    {
      itineraryId,
      title: String(input.sourceTitle || 'Itinerary').trim() || 'Itinerary',
      daysLabel: input.daysLabel || computeDaysLabel(tripStartISO, tripEndISO),
      tripStartISO,
      tripEndISO,
      itineraryText: String(input.itineraryText || ''),
      periodTimes: input.periodTimes || { morning: '09:00', afternoon: '14:00', evening: '19:00' },
      tzOffsetMinutes: new Date().getTimezoneOffset(),
      tzName: Intl.DateTimeFormat().resolvedOptions().timeZone || null,
      enabled: true,
      disabledAtMs: null,
      disabledAt: null,
      enabledAtMs: Date.now(),
      updatedAtMs: Date.now(),
      enabledAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  return { ok: true as const, mode: 'server' as const };
}

export async function disableItineraryReminders(uid: string, itineraryId: string) {
  const sourceId = String(itineraryId || '').trim();
  if (!uid || !sourceId) return { ok: false as const };

  await setDoc(
    doc(db, 'users', uid, 'reminderSources', sourceId),
    {
      enabled: false,
      disabledAtMs: Date.now(),
      updatedAtMs: Date.now(),
      disabledAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  const notifQuery = query(collection(db, 'users', uid, 'notifications'), where('sourceItineraryId', '==', sourceId));
  const snap = await getDocs(notifQuery);

  if (!snap.empty) {
    const batch = writeBatch(db);
    snap.docs.forEach((entry) => {
      batch.update(entry.ref, {
        deleted: true,
        deletedAtMs: Date.now(),
        updatedAtMs: Date.now(),
      });
    });
    await batch.commit();
  }

  return { ok: true as const };
}

export async function markNotificationRead(uid: string, notificationId: string) {
  await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
    read: true,
    readAtMs: Date.now(),
    updatedAtMs: Date.now(),
  });
}

export async function markNotificationDone(uid: string, notificationId: string) {
  await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
    done: true,
    doneAtMs: Date.now(),
    updatedAtMs: Date.now(),
  });
}

export async function deleteNotification(uid: string, notificationId: string) {
  await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
    deleted: true,
    deletedAtMs: Date.now(),
    updatedAtMs: Date.now(),
  });
}

export function buildUpcomingPreview(input: {
  itineraryId: string;
  itineraryText: string;
  tripStartISO: string | null;
  periodTimes?: Record<string, string> | null;
  nowMs?: number;
}) {
  const nowMs = input.nowMs ?? Date.now();
  if (!input.tripStartISO || !input.itineraryText) return [];

  const timed = extractTimedItemsByDay(input.itineraryText, input.tripStartISO);
  const items = timed.length ? timed : extractPeriodItemsByDay(input.itineraryText, input.tripStartISO, input.periodTimes || null);
  const type = timed.length ? 'time-based' : 'time-slot';

  return items
    .map((item) => ({
      id: buildNotificationId(input.itineraryId, item.whenMs, item.label),
      whenMs: item.whenMs,
      timeLabel: item.timeLabel || null,
      endLabel: item.endLabel || null,
      label: item.label || '',
      dayNum: item.dayNum || 1,
      type,
    }))
    .filter((item) => item.whenMs > nowMs + 60_000)
    .sort((left, right) => left.whenMs - right.whenMs)
    .slice(0, 12);
}