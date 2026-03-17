// src/features/notifications/components/NotificationsBootstrap.tsx
import { useEffect } from 'react';
import { useAuthStore } from '../../auth/store/auth.store';
import { useNotificationsStore } from '../../../store/notifications.store';
import {
  subscribeToNotificationFeed,
  subscribeToReminderSources,
} from '../../../services/firebase/notifications.service';
import {
  configureNativeNotificationChannel,
  getCurrentPushPermissionStatus,
  getInitialNotificationOpen,
  subscribeToNotificationOpens,
} from '../../../services/notifications/nativeNotifications';
import { navigateToTab } from '../../../app/navigation/navigationRef';

export default function NotificationsBootstrap() {
  const user = useAuthStore((state) => state.user);
  const setLoadingFeed = useNotificationsStore((state) => state.setLoadingFeed);
  const setLoadingSources = useNotificationsStore((state) => state.setLoadingSources);
  const hydrateReminders = useNotificationsStore((state) => state.hydrateReminders);
  const hydrateSources = useNotificationsStore((state) => state.hydrateSources);
  const setError = useNotificationsStore((state) => state.setError);
  const setPermissionStatus = useNotificationsStore((state) => state.setPermissionStatus);
  const pendingOpen = useNotificationsStore((state) => state.pendingOpen);
  const setPendingOpen = useNotificationsStore((state) => state.setPendingOpen);
  const resetForSignedOut = useNotificationsStore((state) => state.resetForSignedOut);
  const upsertReminder = useNotificationsStore((state) => state.upsertReminder);
  const setActiveItineraryId = useNotificationsStore((state) => state.setActiveItineraryId);

  useEffect(() => {
    configureNativeNotificationChannel().catch(() => undefined);
    getCurrentPushPermissionStatus()
      .then(setPermissionStatus)
      .catch(() => setPermissionStatus('unknown'));

    getInitialNotificationOpen()
      .then((target) => {
        if (target) {
          setPendingOpen(target);
        }
      })
      .catch(() => undefined);

    const unsubscribe = subscribeToNotificationOpens(
      (target) => {
        setPendingOpen(target);
      },
      (target) => {
        if (target.notificationId) {
          upsertReminder({
            id: target.notificationId,
            sourceItineraryId: target.itineraryId || '__unknown',
            itineraryId: target.itineraryId || '__unknown',
            title: 'TravelMate reminder',
            body: 'A reminder is due now.',
            label: 'Reminder',
            type: 'time-based',
            whenMs: target.whenMs,
            scheduledDateTimeMs: target.whenMs,
            timeLabel: null,
            endLabel: null,
            dayNum: null,
            read: false,
            done: false,
            deleted: false,
            createdAtMs: Date.now(),
            readAtMs: null,
            doneAtMs: null,
            deletedAtMs: null,
          });
        }
      },
    );

    return unsubscribe;
  }, [setPendingOpen, setPermissionStatus, upsertReminder]);

  useEffect(() => {
    if (!user?.uid) {
      resetForSignedOut();
      return;
    }

    setLoadingSources(true);
    setLoadingFeed(true);

    const unsubscribeSources = subscribeToReminderSources(
      user.uid,
      (rows) => {
        hydrateSources(rows);
      },
      (message) => {
        setLoadingSources(false);
        setError(message);
      },
    );

    const unsubscribeFeed = subscribeToNotificationFeed(
      user.uid,
      (rows) => {
        hydrateReminders(rows);
      },
      (message) => {
        setLoadingFeed(false);
        setError(message);
      },
    );

    return () => {
      unsubscribeSources();
      unsubscribeFeed();
    };
  }, [hydrateReminders, hydrateSources, resetForSignedOut, setError, setLoadingFeed, setLoadingSources, user?.uid]);

  useEffect(() => {
    if (!user?.uid || !pendingOpen) return;

    if (pendingOpen.itineraryId) {
      setActiveItineraryId(pendingOpen.itineraryId);
    }

    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const tryNavigate = () => {
      if (cancelled) return;
      const navigated = navigateToTab('Notifications');
      if (navigated) {
        setPendingOpen(null);
        return;
      }
      attempts += 1;
      if (attempts < 10) {
        timer = setTimeout(tryNavigate, 250);
      }
    };

    tryNavigate();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [pendingOpen, setActiveItineraryId, setPendingOpen, user?.uid]);

  return null;
}