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
  useWindowDimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import AppScreen from '../../../components/common/AppScreen';
import { useAuthStore } from '../../auth/store/auth.store';
import {
  buildUpcomingPreview,
  deleteNotification,
  disableItineraryReminders,
  markNotificationDone,
  markNotificationRead,
  saveDevicePushToken,
} from '../../../services/firebase/notifications.service';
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
        <Text style={styles.rowTitle} numberOfLines={2}>
          {item.label || 'Reminder'}
        </Text>
        <Text style={styles.rowMeta}>
          {item.timeLabel || formatAbsolute(item.whenMs)} • {formatRelative(item.whenMs)}
        </Text>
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
          <Text style={styles.rowTitle} numberOfLines={2}>
            {item.body || item.label || 'Reminder'}
          </Text>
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

        <Pressable onPress={onDelete} style={({ pressed }) => [styles.inlineButton, styles.deleteInlineButton, pressed ? styles.pressed : null]}>
          <Text style={styles.deleteInlineButtonText}>Delete</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function NotificationsScreen() {
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const isWide = width >= 900;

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
    if (!sources.length) return null;

    const exact = sources.find((source) => source.itineraryId === activeItineraryId);
    return exact || sources[0] || null;
  }, [activeItineraryId, sources]);

  const feed = useMemo(
    () => reminderOrder.map((id) => remindersById[id]).filter(Boolean),
    [reminderOrder, remindersById],
  );

  const filteredFeed = useMemo(() => {
    const nowMs = Date.now();

    return feed.filter((row) => {
      if (!row || row.deleted) return false;

      if (
        activeSource &&
        row.itineraryId !== activeSource.itineraryId &&
        row.sourceItineraryId !== activeSource.itineraryId
      ) {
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

  const unreadCount = useMemo(
    () => feed.filter((row) => !row.read && !row.deleted).length,
    [feed],
  );

  const dueNowCount = useMemo(() => {
    const nowMs = Date.now();
    return feed.filter((row) => isVisibleNow(row, nowMs)).length;
  }, [feed]);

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
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Unable to save the device push token.',
      );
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
  setActiveItineraryId(itineraryId);
  selectItinerary(itineraryId);
  navigation.navigate('Itineraries' as never);
}

  function confirmDisable(itineraryId: string) {
    const source = sources.find((item) => item.itineraryId === itineraryId);
    if (!source?.id || !user?.uid) return;

    Alert.alert(
      'Disable reminders?',
      `Disable reminders for "${source.title || 'this itinerary'}"?`,
      [
        {
          text: 'Keep reminders',
          style: 'cancel',
        },
        {
          text: 'Disable',
          style: 'destructive',
          onPress: async () => {
            setBusySourceId(itineraryId);
            try {
              await disableItineraryReminders(user.uid, source.id);
              if (activeItineraryId === itineraryId) {
                setActiveItineraryId(null);
              }
            } finally {
              setBusySourceId(null);
            }
          },
        },
      ],
    );
  }

  return (
    <AppScreen>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Reminders</Text>
        </View>

        {banner ? (
          <Pressable
            onPress={dismissBanner}
            style={({ pressed }) => [styles.bannerCard, pressed ? styles.pressed : null]}
          >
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

        <View style={[styles.columns, isWide ? styles.columnsWide : null]}>
          <View style={[styles.leftColumn, isWide ? styles.leftColumnWide : null]}>
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Reminders</Text>
              </View>

              <View style={styles.cardBody}>
                <View style={styles.topActionsWrap}>
                  <Pressable
                    onPress={handleEnablePush}
                    disabled={!user?.uid || registeringToken}
                    style={({ pressed }) => [
                      styles.actionButton,
                      (!user?.uid || registeringToken) ? styles.buttonDisabled : null,
                      pressed ? styles.pressed : null,
                    ]}
                  >
                    {registeringToken ? (
                      <ActivityIndicator color="#111827" size="small" />
                    ) : (
                      <Text style={styles.actionButtonText}>
                        {devicePushToken ? 'Refresh push token' : 'Enable browser notifications'}
                      </Text>
                    )}
                  </Pressable>

                  <Pressable
                    onPress={() => navigation.navigate('Itineraries' as never)}
                    style={({ pressed }) => [styles.actionButton, pressed ? styles.pressed : null]}
                  >
                    <Text style={styles.actionButtonText}>Manage itineraries</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => navigation.navigate('Notifications' as never)}
                    style={({ pressed }) => [styles.smallActionButton, pressed ? styles.pressed : null]}
                  >
                    <Text style={styles.smallActionButtonText}>Refresh</Text>
                  </Pressable>
                </View>

                {!user?.uid ? (
                  <EmptyState
                    title="Sign in required"
                    body="Sign in first so mobile can load your itinerary reminders and notification feed."
                  />
                ) : loadingSources && sources.length === 0 ? (
                  <View style={styles.loadingState}>
                    <ActivityIndicator color="#00D084" />
                    <Text style={styles.loadingText}>Loading reminder sources…</Text>
                  </View>
                ) : sources.length === 0 ? (
                  <EmptyState
                    title="No reminders enabled yet"
                    body="Open a saved itinerary and enable reminders there."
                  />
                ) : (
                  <View style={styles.list}>
                    {sources.map((source) => {
                      const selected = activeSource?.itineraryId === source.itineraryId;

                      return (
                        <Pressable
                          key={source.id}
                          onPress={() => setActiveItineraryId(source.itineraryId)}
                          style={({ pressed }) => [
                            styles.sourceCard,
                            selected ? styles.sourceCardActive : null,
                            pressed ? styles.pressed : null,
                          ]}
                        >
                          <View style={styles.sourceCardTop}>
                            <View style={styles.sourceTextWrap}>
                              <Text style={styles.sourceTitle} numberOfLines={2}>
                                {source.title}
                              </Text>
                              <Text style={styles.sourceMeta} numberOfLines={1}>
                                {source.tripStartISO && source.tripEndISO
                                  ? `${source.tripStartISO} → ${source.tripEndISO}`
                                  : source.daysLabel || 'Reminder-enabled itinerary'}
                              </Text>
                            </View>

                            <Pressable
                              onPress={() => confirmDisable(source.itineraryId)}
                              disabled={busySourceId === source.itineraryId}
                              style={({ pressed }) => [
                                styles.moreButton,
                                busySourceId === source.itineraryId ? styles.buttonDisabled : null,
                                pressed ? styles.pressed : null,
                              ]}
                            >
                              <Text style={styles.moreButtonText}>
                                {busySourceId === source.itineraryId ? '…' : '⋯'}
                              </Text>
                            </Pressable>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            </View>
          </View>

          <View style={styles.rightColumn}>
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Notifications</Text>
              </View>

              <View style={styles.cardBody}>
                <View style={styles.feedMetaRow}>
                  <View style={styles.counterChip}>
                    <Text style={styles.counterChipText}>{unreadCount} unread</Text>
                  </View>
                  <View style={styles.counterChip}>
                    <Text style={styles.counterChipText}>{dueNowCount} due now</Text>
                  </View>

                  <View style={styles.toggleRow}>
                    {(['all', 'upcoming', 'completed'] as const).map((value) => (
                      <Pressable
                        key={value}
                        onPress={() => setFilter(value)}
                        style={({ pressed }) => [
                          styles.filterChip,
                          filter === value ? styles.filterChipActive : null,
                          pressed ? styles.pressed : null,
                        ]}
                      >
                        <Text style={styles.filterChipText}>
                          {value === 'all'
                            ? 'All'
                            : value === 'upcoming'
                              ? 'Due now'
                              : 'Done'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                <View style={styles.feedSection}>
                  <Text style={styles.feedSectionTitle}>Due now</Text>
                  <Text style={styles.feedSectionHint}>
                    Shows when it’s time (early by ~1 min, stays for ~15 min).
                  </Text>

                  {!user?.uid ? (
                    <EmptyState
                      title="Sign in required"
                      body="Notification history is tied to your signed-in account."
                    />
                  ) : loadingFeed && filteredFeed.length === 0 ? (
                    <View style={styles.loadingState}>
                      <ActivityIndicator color="#00D084" />
                      <Text style={styles.loadingText}>Loading notifications…</Text>
                    </View>
                  ) : filteredFeed.length === 0 ? (
                    <Text style={styles.noFeedText}>No reminders due yet.</Text>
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
                      {busyNotificationId ? (
                        <Text style={styles.busyHint}>Updating notification…</Text>
                      ) : null}
                    </View>
                  )}
                </View>

                <View style={styles.divider} />

                <View style={styles.feedSection}>
                  <View style={styles.upcomingHeader}>
                    <Text style={styles.feedSectionTitle}>Upcoming</Text>
                    <Text style={styles.upcomingPreviewLabel}>Preview of next reminders.</Text>
                  </View>

                  {!activeSource ? (
                    <Text style={styles.noFeedText}>No upcoming items detected.</Text>
                  ) : previewItems.length === 0 ? (
                    <Text style={styles.noFeedText}>No upcoming items detected.</Text>
                  ) : (
                    <View style={styles.list}>
                      {previewItems.map((item) => (
                        <PreviewRowCard key={item.id} item={item} />
                      ))}
                    </View>
                  )}
                </View>

                {!!devicePushToken ? (
                  <View style={styles.tokenMetaBox}>
                    <Text style={styles.tokenMetaTitle}>Push ready</Text>
                    <Text style={styles.tokenMetaBody}>
                      {tokenPlatform ? `${tokenPlatform} token saved.` : 'Device token saved.'}
                    </Text>
                    <Text style={styles.tokenMetaSmall} numberOfLines={1}>
                      {permissionStatus || 'permission unknown'}
                    </Text>
                  </View>
                ) : null}

                <Text style={styles.footnote}>
                  Native device tokens still require a real device build. Expo Go can show the UI,
                  but not the full production push flow.
                </Text>
              </View>
            </View>
          </View>
        </View>

        {activeSource ? (
          <View style={styles.hiddenUtilityCard}>
            <View style={styles.utilityHeaderRow}>
              <Text style={styles.utilityTitle}>Active itinerary tools</Text>
              <Pressable
                onPress={() => handleManageItinerary(activeSource.itineraryId)}
                style={({ pressed }) => [styles.inlineButton, pressed ? styles.pressed : null]}
              >
                <Text style={styles.inlineButtonText}>Manage itinerary</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 28,
    gap: 14,
    width: '100%',
  },
  pageHeader: {
    paddingHorizontal: 4,
    paddingTop: 0,
    paddingBottom: 2,
  },
  pageTitle: {
    color: '#1A1A1A',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  columns: {
    gap: 14,
  },
  columnsWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  leftColumn: {
    width: '100%',
  },
  leftColumnWide: {
    width: 360,
    flexShrink: 0,
  },
  rightColumn: {
    flex: 1,
    minWidth: 0,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#F5F7F8',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  cardHeader: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E3E7EC',
    backgroundColor: '#F5F7F8',
  },
  cardTitle: {
    color: '#1A1A1A',
    fontSize: 16,
    fontWeight: '900',
  },
  cardBody: {
    padding: 14,
    gap: 12,
  },
  topActionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  actionButton: {
    minHeight: 38,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  actionButtonText: {
    color: '#1F2937',
    fontSize: 13,
    fontWeight: '900',
  },
  smallActionButton: {
    minHeight: 34,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  smallActionButtonText: {
    color: '#1F2937',
    fontSize: 13,
    fontWeight: '900',
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  sourceCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 12,
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  sourceCardActive: {
    borderColor: 'rgba(0, 208, 132, 0.75)',
    backgroundColor: '#F3FFFA',
    shadowColor: '#00D084',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
    elevation: 3,
  },
  sourceCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  sourceTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  sourceTitle: {
    color: '#1A1A1A',
    fontSize: 15,
    fontWeight: '900',
    lineHeight: 21,
  },
  sourceMeta: {
    color: '#667085',
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 18,
    marginTop: 4,
  },
  moreButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#F8FAFB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreButtonText: {
    color: '#374151',
    fontSize: 18,
    lineHeight: 18,
    fontWeight: '700',
  },
  feedMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  counterChip: {
    minHeight: 24,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#F8FAFB',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  counterChipText: {
    color: '#4B5563',
    fontSize: 12,
    fontWeight: '800',
  },
  toggleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginLeft: 'auto',
  },
  filterChip: {
    minHeight: 28,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  filterChipActive: {
    borderColor: 'rgba(0, 208, 132, 0.55)',
    backgroundColor: '#EAFBF4',
  },
  filterChipText: {
    color: '#374151',
    fontSize: 12,
    fontWeight: '900',
  },
  feedSection: {
    gap: 10,
  },
  feedSectionTitle: {
    color: '#1A1A1A',
    fontSize: 16,
    fontWeight: '900',
  },
  feedSectionHint: {
    color: '#6B7280',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700',
  },
  upcomingHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
  },
  upcomingPreviewLabel: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '700',
  },
  noFeedText: {
    color: '#2B2B2B',
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '500',
  },
  divider: {
    height: 1,
    backgroundColor: '#E5E7EB',
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E4E7EC',
    backgroundColor: '#FFFFFF',
    padding: 12,
  },
  previewIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F4F7F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewIcon: {
    fontSize: 16,
  },
  previewTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  feedCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    padding: 12,
    gap: 12,
  },
  feedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  feedIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F4F7F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedIcon: {
    fontSize: 17,
  },
  feedTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  rowTitle: {
    color: '#1A1A1A',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '900',
  },
  rowMeta: {
    color: '#6B7280',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
  },
  rowSubMeta: {
    color: '#9CA3AF',
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
  },
  feedActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  inlineButton: {
    minHeight: 32,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  inlineButtonText: {
    color: '#1F2937',
    fontSize: 12,
    fontWeight: '900',
  },
  deleteInlineButton: {
    backgroundColor: '#FFF8F7',
    borderColor: 'rgba(255, 90, 79, 0.3)',
  },
  deleteInlineButtonText: {
    color: '#FF5A4F',
    fontSize: 12,
    fontWeight: '900',
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    padding: 14,
    gap: 8,
  },
  emptyTitle: {
    color: '#1A1A1A',
    fontSize: 15,
    fontWeight: '900',
  },
  emptyBody: {
    color: '#6B7280',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  loadingState: {
    minHeight: 120,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    color: '#6B7280',
    fontSize: 14,
    fontWeight: '700',
  },
  list: {
    gap: 10,
  },
  busyHint: {
    color: '#6B7280',
    fontSize: 12,
    fontWeight: '700',
  },
  bannerCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(0, 208, 132, 0.35)',
    backgroundColor: '#F0FFF7',
    padding: 14,
    gap: 6,
  },
  bannerTitle: {
    color: '#0F8A5F',
    fontSize: 15,
    fontWeight: '900',
  },
  bannerBody: {
    color: '#166534',
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  errorCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F3C78A',
    backgroundColor: '#FFF7ED',
    padding: 14,
    gap: 6,
  },
  errorTitle: {
    color: '#B45309',
    fontSize: 15,
    fontWeight: '900',
  },
  errorText: {
    color: '#92400E',
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  tokenMetaBox: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    padding: 12,
    gap: 4,
  },
  tokenMetaTitle: {
    color: '#1A1A1A',
    fontSize: 14,
    fontWeight: '900',
  },
  tokenMetaBody: {
    color: '#4B5563',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
  },
  tokenMetaSmall: {
    color: '#9CA3AF',
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
  },
  footnote: {
    color: '#6B7280',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
  },
  hiddenUtilityCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#F5F7F8',
    padding: 12,
  },
  utilityHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  utilityTitle: {
    color: '#374151',
    fontSize: 13,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.84,
  },
});