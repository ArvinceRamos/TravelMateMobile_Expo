// src/features/notifications/screens/NotificationsScreen.tsx
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import AppScreen from '../../../components/common/AppScreen';
import { theme } from '../../../config/theme';
import { useAuthStore } from '../../auth/store/auth.store';
import { buildUpcomingPreview, deleteNotification, disableItineraryReminders, markNotificationDone, markNotificationRead, saveDevicePushToken } from '../../../services/firebase/notifications.service';
import { requestNativePushPermissionAndToken } from '../../../services/notifications/nativeNotifications';
import { useItineraryStore } from '../../../store/itinerary.store';
import { useNotificationsStore } from '../../../store/notifications.store';

const DUE_LEAD_MS = 60 * 1000;
const OVERDUE_KEEP_MS = 15 * 60 * 1000;

type FeedRow = ReturnType<typeof useNotificationsStore.getState>['remindersById'][string];
type PreviewRow = ReturnType<typeof buildUpcomingPreview>[number];

function formatAbsolute(value: number | null | undefined) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'No time';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function formatRelative(value: number | null | undefined) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'No time';

  const diff = value - Date.now();
  const minutes = Math.round(Math.abs(diff) / 60000);
  if (minutes < 1) return diff >= 0 ? 'now' : 'just now';
  if (minutes < 60) return diff >= 0 ? `in ${minutes}m` : `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return diff >= 0 ? `in ${hours}h` : `${hours}h ago`;
  const days = Math.round(hours / 24);
  return diff >= 0 ? `in ${days}d` : `${days}d ago`;
}

function notificationIcon(type: string | null | undefined) {
  if (type === 'time-based') return '⏰';
  if (type === 'time-slot') return '🕒';
  return '🔔';
}

function isVisibleNow(row: FeedRow, nowMs: number) {
  const when = row?.scheduledDateTimeMs ?? row?.whenMs ?? null;
  if (!when) return true;
  if (row.deleted || row.done) return false;
  return when <= nowMs + DUE_LEAD_MS && when >= nowMs - OVERDUE_KEEP_MS;
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
    </View>
  );
}

function PreviewRowCard({ item }: { item: PreviewRow }) {
  return (
    <View style={styles.previewRow}>
      <View style={styles.previewIconWrap}>
        <Text style={styles.previewIcon}>{notificationIcon(item.type)}</Text>
      </View>
      <View style={styles.previewTextWrap}>
        <Text style={styles.rowTitle} numberOfLines={2}>{item.label || 'Reminder'}</Text>
        <Text style={styles.rowMeta}>{item.timeLabel || formatAbsolute(item.whenMs)} • {formatRelative(item.whenMs)}</Text>
      </View>
    </View>
  );
}

function FeedCard({
  item,
  onRead,
  onDone,
  onDelete,
}: {
  item: FeedRow;
  onRead: () => void;
  onDone: () => void;
  onDelete: () => void;
}) {
  const when = item.scheduledDateTimeMs ?? item.whenMs ?? null;

  return (
    <View style={styles.feedCard}>
      <View style={styles.feedHeaderRow}>
        <View style={styles.feedIconWrap}>
          <Text style={styles.feedIcon}>{notificationIcon(item.type)}</Text>
        </View>
        <View style={styles.feedTextWrap}>
          <Text style={styles.rowTitle} numberOfLines={2}>{item.body || item.label || 'Reminder'}</Text>
          <Text style={styles.rowMeta}>
            {item.title || 'Itinerary'}
            {when ? ` • ${formatRelative(when)}` : ''}
          </Text>
          {when ? <Text style={styles.rowSubMeta}>{formatAbsolute(when)}</Text> : null}
        </View>
      </View>

      <View style={styles.feedActionsRow}>
        {!item.read ? (
          <Pressable onPress={onRead} style={({ pressed }) => [styles.inlineButton, pressed ? styles.pressed : null]}>
            <Text style={styles.inlineButtonText}>Mark read</Text>
          </Pressable>
        ) : null}
        {!item.done ? (
          <Pressable onPress={onDone} style={({ pressed }) => [styles.inlineButton, pressed ? styles.pressed : null]}>
            <Text style={styles.inlineButtonText}>Done</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={onDelete} style={({ pressed }) => [styles.inlineButton, pressed ? styles.pressed : null]}>
          <Text style={styles.inlineButtonText}>Delete</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function NotificationsScreen() {
  const navigation = useNavigation();
  const user = useAuthStore((state) => state.user);
  const filter = useNotificationsStore((state) => state.filter);
  const permissionStatus = useNotificationsStore((state) => state.permissionStatus);
  const devicePushToken = useNotificationsStore((state) => state.devicePushToken);
  const tokenPlatform = useNotificationsStore((state) => state.tokenPlatform);
  const registeringToken = useNotificationsStore((state) => state.registeringToken);
  const loadingFeed = useNotificationsStore((state) => state.loadingFeed);
  const loadingSources = useNotificationsStore((state) => state.loadingSources);
  const activeItineraryId = useNotificationsStore((state) => state.activeItineraryId);
  const reminderOrder = useNotificationsStore((state) => state.reminderOrder);
  const remindersById = useNotificationsStore((state) => state.remindersById);
  const sourceOrder = useNotificationsStore((state) => state.sourceOrder);
  const sourcesById = useNotificationsStore((state) => state.sourcesById);
  const banner = useNotificationsStore((state) => state.banner);
  const error = useNotificationsStore((state) => state.error);
  const setFilter = useNotificationsStore((state) => state.setFilter);
  const setPermissionStatus = useNotificationsStore((state) => state.setPermissionStatus);
  const setRegisteringToken = useNotificationsStore((state) => state.setRegisteringToken);
  const setTokenRegistration = useNotificationsStore((state) => state.setTokenRegistration);
  const setError = useNotificationsStore((state) => state.setError);
  const setActiveItineraryId = useNotificationsStore((state) => state.setActiveItineraryId);
  const dismissBanner = useNotificationsStore((state) => state.dismissBanner);
  const markReminderReadLocal = useNotificationsStore((state) => state.markReminderReadLocal);
  const markReminderDoneLocal = useNotificationsStore((state) => state.markReminderDoneLocal);
  const markReminderDeletedLocal = useNotificationsStore((state) => state.markReminderDeletedLocal);
  const selectItinerary = useItineraryStore((state) => state.selectItinerary);
  const [busyNotificationId, setBusyNotificationId] = useState<string | null>(null);
  const [busySourceId, setBusySourceId] = useState<string | null>(null);

  const sources = useMemo(
    () => sourceOrder.map((id) => sourcesById[id]).filter(Boolean),
    [sourceOrder, sourcesById],
  );

  const activeSource = useMemo(() => {
    if (activeItineraryId && sourcesById[activeItineraryId]) return sourcesById[activeItineraryId];
    return sources[0] || null;
  }, [activeItineraryId, sources, sourcesById]);

  const feed = useMemo(() => reminderOrder.map((id) => remindersById[id]).filter(Boolean), [reminderOrder, remindersById]);

  const filteredFeed = useMemo(() => {
    const nowMs = Date.now();
    return feed.filter((row) => {
      if (!row || row.deleted) return false;
      if (activeSource && row.itineraryId !== activeSource.itineraryId && row.sourceItineraryId !== activeSource.itineraryId) {
        return false;
      }
      if (filter === 'completed') return row.done;
      if (filter === 'upcoming') return !row.done && isVisibleNow(row, nowMs);
      return true;
    });
  }, [activeSource, feed, filter]);

  const previewItems = useMemo(() => {
    if (!activeSource) return [];
    return buildUpcomingPreview({
      itineraryId: activeSource.itineraryId,
      itineraryText: activeSource.itineraryText,
      tripStartISO: activeSource.tripStartISO,
      periodTimes: activeSource.periodTimes,
    });
  }, [activeSource]);

  const unreadCount = useMemo(() => feed.filter((row) => !row.read && !row.deleted).length, [feed]);

  async function handleEnablePush() {
    if (!user?.uid || registeringToken) return;

    setRegisteringToken(true);
    setError(null);

    const result = await requestNativePushPermissionAndToken();
    setPermissionStatus(result.permissionStatus);

    if (!result.ok) {
      setRegisteringToken(false);
      setError(result.message);
      return;
    }

    try {
      await saveDevicePushToken(user.uid, result.token, result.tokenPlatform);
      setTokenRegistration(result.token, result.tokenPlatform);
      setError(null);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save the device push token.');
    } finally {
      setRegisteringToken(false);
    }
  }

  async function handleMarkRead(notificationId: string) {
    if (!user?.uid || !notificationId || busyNotificationId) return;
    setBusyNotificationId(notificationId);
    try {
      await markNotificationRead(user.uid, notificationId);
      markReminderReadLocal(notificationId);
    } finally {
      setBusyNotificationId(null);
    }
  }

  async function handleMarkDone(notificationId: string) {
    if (!user?.uid || !notificationId || busyNotificationId) return;
    setBusyNotificationId(notificationId);
    try {
      await markNotificationDone(user.uid, notificationId);
      markReminderDoneLocal(notificationId);
    } finally {
      setBusyNotificationId(null);
    }
  }

  async function handleDelete(notificationId: string) {
    if (!user?.uid || !notificationId || busyNotificationId) return;
    setBusyNotificationId(notificationId);
    try {
      await deleteNotification(user.uid, notificationId);
      markReminderDeletedLocal(notificationId);
    } finally {
      setBusyNotificationId(null);
    }
  }

  function handleManageItinerary(itineraryId: string) {
    selectItinerary(itineraryId);
    navigation.navigate('Itineraries' as never);
  }

  function confirmDisable(sourceId: string) {
    Alert.alert('Disable reminders?', 'This stops future reminders for this itinerary and hides existing reminder rows.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disable',
        style: 'destructive',
        onPress: async () => {
          if (!user?.uid || busySourceId) return;
          setBusySourceId(sourceId);
          try {
            await disableItineraryReminders(user.uid, sourceId);
            if (activeItineraryId === sourceId) {
              setActiveItineraryId(null);
            }
          } finally {
            setBusySourceId(null);
          }
        },
      },
    ]);
  }

  return (
    <AppScreen>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.heroCard}>
          <Text style={styles.eyebrow}>Phase 9</Text>
          <Text style={styles.title}>Notifications and reminders</Text>
          <Text style={styles.subtitle}>
            Firestore-backed reminders stay in sync with the backend worker, while native permission and token setup stays mobile-first.
          </Text>
          <View style={styles.statusRow}>
            <View style={styles.statusChip}>
              <Text style={styles.statusChipText}>Unread {unreadCount}</Text>
            </View>
            <View style={styles.statusChip}>
              <Text style={styles.statusChipText}>Permission {permissionStatus}</Text>
            </View>
            {devicePushToken ? (
              <View style={styles.statusChip}>
                <Text style={styles.statusChipText}>Push ready{tokenPlatform ? ` • ${tokenPlatform}` : ''}</Text>
              </View>
            ) : null}
          </View>
          <Pressable
            onPress={handleEnablePush}
            disabled={!user?.uid || registeringToken}
            style={({ pressed }) => [styles.primaryButton, pressed && !registeringToken ? styles.pressed : null, !user?.uid || registeringToken ? styles.buttonDisabled : null]}
          >
            {registeringToken ? <ActivityIndicator color={theme.colors.text} /> : <Text style={styles.primaryButtonText}>{devicePushToken ? 'Refresh push token' : 'Enable push alerts'}</Text>}
          </Pressable>
          <Text style={styles.helpText}>
            In Expo-managed apps, direct FCM/APNs device tokens require a native build on a physical device. Expo Go can show the screen, but not the final device token flow.
          </Text>
        </View>

        {banner ? (
          <Pressable onPress={dismissBanner} style={({ pressed }) => [styles.bannerCard, pressed ? styles.pressed : null]}>
            <Text style={styles.bannerTitle}>{banner.title}</Text>
            <Text style={styles.bannerBody}>{banner.body}</Text>
          </Pressable>
        ) : null}

        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorTitle}>Notification setup issue</Text>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>Reminder-enabled itineraries</Text>
              <Text style={styles.sectionSubtitle}>Pick an itinerary to inspect its current reminders and next upcoming items.</Text>
            </View>
          </View>

          {!user?.uid ? (
            <EmptyState title="Sign in required" body="Sign in first so mobile can subscribe to your reminder sources and notification feed." />
          ) : loadingSources && sources.length === 0 ? (
            <View style={styles.loadingState}>
              <ActivityIndicator color={theme.colors.primary} />
              <Text style={styles.loadingText}>Loading reminder sources…</Text>
            </View>
          ) : sources.length === 0 ? (
            <EmptyState title="No reminders enabled yet" body="Open a saved itinerary and enable reminders there. Then return here to manage push setup and notification history." />
          ) : (
            <View style={styles.list}>
              {sources.map((source) => {
                const selected = activeSource?.itineraryId === source.itineraryId;
                return (
                  <Pressable
                    key={source.id}
                    onPress={() => setActiveItineraryId(source.itineraryId)}
                    style={({ pressed }) => [styles.sourceCard, selected ? styles.sourceCardActive : null, pressed ? styles.pressed : null]}
                  >
                    <View style={styles.sourceTopRow}>
                      <View style={styles.sourceTextWrap}>
                        <Text style={styles.sourceTitle}>{source.title}</Text>
                        <Text style={styles.sourceMeta}>
                          {source.daysLabel || 'Reminders enabled'}
                          {source.tripStartISO && source.tripEndISO ? ` • ${source.tripStartISO} → ${source.tripEndISO}` : ''}
                        </Text>
                      </View>
                      {selected ? <Text style={styles.selectedBadge}>Active</Text> : null}
                    </View>
                    <View style={styles.sourceActionsRow}>
                      <Pressable onPress={() => handleManageItinerary(source.itineraryId)} style={({ pressed }) => [styles.inlineButton, pressed ? styles.pressed : null]}>
                        <Text style={styles.inlineButtonText}>Manage itinerary</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => confirmDisable(source.itineraryId)}
                        disabled={busySourceId === source.itineraryId}
                        style={({ pressed }) => [styles.inlineButton, pressed && busySourceId !== source.itineraryId ? styles.pressed : null, busySourceId === source.itineraryId ? styles.buttonDisabled : null]}
                      >
                        <Text style={styles.inlineButtonText}>{busySourceId === source.itineraryId ? 'Disabling…' : 'Disable reminders'}</Text>
                      </Pressable>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {activeSource ? (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Next upcoming reminders</Text>
                <Text style={styles.sectionSubtitle}>Preview parsed from the same reminder source document used by the backend worker.</Text>
              </View>
            </View>
            {previewItems.length === 0 ? (
              <EmptyState title="No future reminder preview" body="Either the trip is finished, or this itinerary has no future time blocks left to surface." />
            ) : (
              <View style={styles.list}>
                {previewItems.map((item) => <PreviewRowCard key={item.id} item={item} />)}
              </View>
            )}
          </View>
        ) : null}

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRowWithFilters}>
            <View>
              <Text style={styles.sectionTitle}>Notification feed</Text>
              <Text style={styles.sectionSubtitle}>Firestore rows generated by the server reminder worker.</Text>
            </View>
            <View style={styles.filterRow}>
              {(['all', 'upcoming', 'completed'] as const).map((value) => (
                <Pressable key={value} onPress={() => setFilter(value)} style={({ pressed }) => [styles.filterChip, filter === value ? styles.filterChipActive : null, pressed ? styles.pressed : null]}>
                  <Text style={styles.filterChipText}>{value}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {!user?.uid ? (
            <EmptyState title="Sign in required" body="Notification history is tied to your signed-in account." />
          ) : loadingFeed && filteredFeed.length === 0 ? (
            <View style={styles.loadingState}>
              <ActivityIndicator color={theme.colors.primary} />
              <Text style={styles.loadingText}>Loading notifications…</Text>
            </View>
          ) : filteredFeed.length === 0 ? (
            <EmptyState title="No matching notifications" body={activeSource ? 'If you just enabled reminders, wait for the backend reminder worker to generate the due notification rows.' : 'Choose a reminder-enabled itinerary to narrow the feed once notifications arrive.'} />
          ) : (
            <View style={styles.list}>
              {filteredFeed.map((item) => (
                <FeedCard
                  key={item.id}
                  item={item}
                  onRead={() => handleMarkRead(item.id)}
                  onDone={() => handleMarkDone(item.id)}
                  onDelete={() => handleDelete(item.id)}
                />
              ))}
              {busyNotificationId ? <Text style={styles.busyHint}>Updating notification…</Text> : null}
            </View>
          )}
        </View>
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: theme.spacing.lg,
    gap: theme.spacing.lg,
    paddingBottom: theme.spacing.xl,
  },
  heroCard: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  eyebrow: {
    color: theme.colors.primary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  title: {
    color: theme.colors.text,
    fontSize: theme.fontSize.xxl,
    fontWeight: '700',
  },
  subtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
    lineHeight: 22,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.xs,
  },
  statusChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 6,
  },
  statusChipText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '600',
  },
  primaryButton: {
    marginTop: theme.spacing.sm,
    alignSelf: 'flex-start',
    minHeight: 46,
    minWidth: 170,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: theme.spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  helpText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  bannerCard: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    gap: theme.spacing.xs,
  },
  bannerTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  bannerBody: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  errorCard: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.danger,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    gap: theme.spacing.xs,
  },
  errorTitle: {
    color: theme.colors.danger,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  errorText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  sectionCard: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  sectionHeader: {
    gap: theme.spacing.xs,
  },
  sectionHeaderRowWithFilters: {
    gap: theme.spacing.md,
  },
  sectionTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.lg,
    fontWeight: '700',
  },
  sectionSubtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
    marginTop: 2,
  },
  loadingState: {
    minHeight: 160,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
  },
  loadingText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
  },
  list: {
    gap: theme.spacing.md,
  },
  sourceCard: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  sourceCardActive: {
    borderColor: theme.colors.primary,
  },
  sourceTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  sourceTextWrap: {
    flex: 1,
    gap: 2,
  },
  sourceTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  sourceMeta: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  selectedBadge: {
    color: theme.colors.primary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  sourceActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  filterChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 6,
  },
  filterChipActive: {
    borderColor: theme.colors.primary,
  },
  filterChipText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '600',
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    padding: theme.spacing.md,
  },
  previewIconWrap: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewIcon: {
    fontSize: 20,
  },
  previewTextWrap: {
    flex: 1,
    gap: 2,
  },
  feedCard: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    padding: theme.spacing.md,
    gap: theme.spacing.md,
  },
  feedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing.md,
  },
  feedIconWrap: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedIcon: {
    fontSize: 20,
  },
  feedTextWrap: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
    lineHeight: 20,
  },
  rowMeta: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 18,
  },
  rowSubMeta: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 18,
  },
  feedActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  inlineButton: {
    minHeight: 36,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  emptyCard: {
    minHeight: 140,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    padding: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  emptyTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyBody: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
    textAlign: 'center',
  },
  busyHint: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  pressed: {
    opacity: 0.82,
  },
});