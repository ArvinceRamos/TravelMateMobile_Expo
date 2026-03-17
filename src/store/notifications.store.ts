// src/store/notifications.store.ts
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { appStorage } from './storage';

export type NotificationFilter = 'all' | 'upcoming' | 'completed';
export type PushPermissionState = 'unknown' | 'granted' | 'denied' | 'undetermined' | 'unsupported';

export type ReminderRecord = {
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

export type ReminderSourceRecord = {
  id: string;
  itineraryId: string;
  title: string;
  daysLabel: string | null;
  tripStartISO: string | null;
  tripEndISO: string | null;
  itineraryText: string;
  periodTimes: Record<string, string> | null;
  tzOffsetMinutes: number | null;
  tzName: string | null;
  enabled: boolean;
  enabledAtMs: number | null;
  updatedAtMs: number | null;
  disabledAtMs: number | null;
};

export type NotificationBanner = {
  kind: 'success' | 'error' | 'info';
  title: string;
  body: string;
  itineraryId?: string | null;
  createdAtMs: number;
};

export type PendingNotificationOpen = {
  itineraryId: string | null;
  notificationId: string | null;
  whenMs: number | null;
  source: 'initial' | 'tap' | 'foreground';
};

type NotificationsState = {
  hasHydrated: boolean;
  filter: NotificationFilter;
  permissionStatus: PushPermissionState;
  registeringToken: boolean;
  loadingFeed: boolean;
  loadingSources: boolean;
  tokenSyncing: boolean;
  lastTokenSyncAtMs: number | null;
  devicePushToken: string | null;
  tokenPlatform: string | null;
  error: string | null;
  activeItineraryId: string | null;
  remindersById: Record<string, ReminderRecord>;
  reminderOrder: string[];
  sourcesById: Record<string, ReminderSourceRecord>;
  sourceOrder: string[];
  banner: NotificationBanner | null;
  pendingOpen: PendingNotificationOpen | null;
  setHasHydrated: (value: boolean) => void;
  setFilter: (filter: NotificationFilter) => void;
  setPermissionStatus: (status: PushPermissionState) => void;
  setRegisteringToken: (value: boolean) => void;
  setLoadingFeed: (value: boolean) => void;
  setLoadingSources: (value: boolean) => void;
  setTokenSyncing: (value: boolean) => void;
  setTokenRegistration: (token: string | null, platform: string | null) => void;
  setError: (message: string | null) => void;
  setActiveItineraryId: (itineraryId: string | null) => void;
  hydrateReminders: (rows: ReminderRecord[]) => void;
  hydrateSources: (rows: ReminderSourceRecord[]) => void;
  upsertReminder: (reminder: ReminderRecord) => void;
  markReminderReadLocal: (reminderId: string) => void;
  markReminderDoneLocal: (reminderId: string) => void;
  markReminderDeletedLocal: (reminderId: string) => void;
  showBanner: (banner: Omit<NotificationBanner, 'createdAtMs'>) => void;
  dismissBanner: () => void;
  setPendingOpen: (target: PendingNotificationOpen | null) => void;
  resetForSignedOut: () => void;
};

function sortReminderRows(rows: ReminderRecord[]): ReminderRecord[] {
  return [...rows].sort((left, right) => {
    const leftMs = left.scheduledDateTimeMs ?? left.whenMs ?? left.createdAtMs ?? 0;
    const rightMs = right.scheduledDateTimeMs ?? right.whenMs ?? right.createdAtMs ?? 0;
    return rightMs - leftMs;
  });
}

function sortSourceRows(rows: ReminderSourceRecord[]): ReminderSourceRecord[] {
  return [...rows].sort((left, right) => {
    const leftMs = left.updatedAtMs ?? left.enabledAtMs ?? 0;
    const rightMs = right.updatedAtMs ?? right.enabledAtMs ?? 0;
    return rightMs - leftMs;
  });
}

export const useNotificationsStore = create<NotificationsState>()(
  persist(
    (set, get) => ({
      hasHydrated: false,
      filter: 'all',
      permissionStatus: 'unknown',
      registeringToken: false,
      loadingFeed: false,
      loadingSources: false,
      tokenSyncing: false,
      lastTokenSyncAtMs: null,
      devicePushToken: null,
      tokenPlatform: null,
      error: null,
      activeItineraryId: null,
      remindersById: {},
      reminderOrder: [],
      sourcesById: {},
      sourceOrder: [],
      banner: null,
      pendingOpen: null,
      setHasHydrated: (value) => set({ hasHydrated: value }),
      setFilter: (filter) => set({ filter }),
      setPermissionStatus: (permissionStatus) => set({ permissionStatus }),
      setRegisteringToken: (registeringToken) => set({ registeringToken }),
      setLoadingFeed: (loadingFeed) => set({ loadingFeed }),
      setLoadingSources: (loadingSources) => set({ loadingSources }),
      setTokenSyncing: (tokenSyncing) => set({ tokenSyncing }),
      setTokenRegistration: (devicePushToken, tokenPlatform) =>
        set({
          devicePushToken,
          tokenPlatform,
          lastTokenSyncAtMs: devicePushToken ? Date.now() : get().lastTokenSyncAtMs,
        }),
      setError: (error) => set({ error }),
      setActiveItineraryId: (activeItineraryId) => set({ activeItineraryId }),
      hydrateReminders: (rows) => {
        const normalized = sortReminderRows(Array.isArray(rows) ? rows.filter(Boolean) : []);
        const remindersById = normalized.reduce<Record<string, ReminderRecord>>((acc, item) => {
          acc[item.id] = item;
          return acc;
        }, {});

        set((state) => {
          const activeId =
            state.activeItineraryId && normalized.some((item) => item.itineraryId === state.activeItineraryId)
              ? state.activeItineraryId
              : state.activeItineraryId;

          return {
            loadingFeed: false,
            error: null,
            remindersById,
            reminderOrder: normalized.map((item) => item.id),
            activeItineraryId: activeId,
          };
        });
      },
      hydrateSources: (rows) => {
        const normalized = sortSourceRows(
          (Array.isArray(rows) ? rows : []).filter((item) => Boolean(item) && item.enabled !== false),
        );
        const sourcesById = normalized.reduce<Record<string, ReminderSourceRecord>>((acc, item) => {
          acc[item.id] = item;
          return acc;
        }, {});

        set((state) => ({
          loadingSources: false,
          error: null,
          sourcesById,
          sourceOrder: normalized.map((item) => item.id),
          activeItineraryId:
            state.activeItineraryId && sourcesById[state.activeItineraryId]
              ? state.activeItineraryId
              : state.activeItineraryId || normalized[0]?.itineraryId || normalized[0]?.id || null,
        }));
      },
      upsertReminder: (reminder) =>
        set((state) => ({
          remindersById: {
            ...state.remindersById,
            [reminder.id]: reminder,
          },
          reminderOrder: state.reminderOrder.includes(reminder.id)
            ? sortReminderRows(
                state.reminderOrder
                  .map((id) => (id === reminder.id ? reminder : state.remindersById[id]))
                  .filter(Boolean) as ReminderRecord[],
              ).map((item) => item.id)
            : sortReminderRows([reminder, ...state.reminderOrder.map((id) => state.remindersById[id]).filter(Boolean)]).map(
                (item) => item.id,
              ),
        })),
      markReminderReadLocal: (reminderId) =>
        set((state) => ({
          remindersById: state.remindersById[reminderId]
            ? {
                ...state.remindersById,
                [reminderId]: {
                  ...state.remindersById[reminderId],
                  read: true,
                  readAtMs: Date.now(),
                },
              }
            : state.remindersById,
        })),
      markReminderDoneLocal: (reminderId) =>
        set((state) => ({
          remindersById: state.remindersById[reminderId]
            ? {
                ...state.remindersById,
                [reminderId]: {
                  ...state.remindersById[reminderId],
                  done: true,
                  doneAtMs: Date.now(),
                },
              }
            : state.remindersById,
        })),
      markReminderDeletedLocal: (reminderId) =>
        set((state) => ({
          remindersById: state.remindersById[reminderId]
            ? {
                ...state.remindersById,
                [reminderId]: {
                  ...state.remindersById[reminderId],
                  deleted: true,
                  deletedAtMs: Date.now(),
                },
              }
            : state.remindersById,
        })),
      showBanner: (banner) =>
        set({
          banner: {
            ...banner,
            createdAtMs: Date.now(),
          },
        }),
      dismissBanner: () => set({ banner: null }),
      setPendingOpen: (pendingOpen) => set({ pendingOpen }),
      resetForSignedOut: () =>
        set({
          loadingFeed: false,
          loadingSources: false,
          tokenSyncing: false,
          error: null,
          activeItineraryId: null,
          remindersById: {},
          reminderOrder: [],
          sourcesById: {},
          sourceOrder: [],
          banner: null,
          pendingOpen: null,
        }),
    }),
    {
      name: 'travelmate-notifications-store',
      storage: appStorage,
      partialize: (state) => ({
        filter: state.filter,
        permissionStatus: state.permissionStatus,
        devicePushToken: state.devicePushToken,
        tokenPlatform: state.tokenPlatform,
        lastTokenSyncAtMs: state.lastTokenSyncAtMs,
        activeItineraryId: state.activeItineraryId,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);