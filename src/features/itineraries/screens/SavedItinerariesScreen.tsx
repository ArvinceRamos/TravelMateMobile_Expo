import React, { useEffect, useMemo, useState } from 'react';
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
import ItineraryCard from '../components/ItineraryCard';
import EditItineraryModal from '../components/EditItineraryModal';
import { subscribeToUserItineraries } from '../../../services/firebase/itinerary.service';
import { useItineraryStore } from '../../../store/itinerary.store';
import { useMapStore } from '../../../store/map.store';
import { computeDaysLabel } from '../../../core/logic/dateTime';
import { enableItineraryReminders } from '../../../services/firebase/notifications.service';
import { useNotificationsStore } from '../../../store/notifications.store';

type ParsedActivity = { start: string; end: string; place: string; desc: string };
type ParsedDay = { title: string; activities: ParsedActivity[] };
type ParsedItinerary = { headerLines: string[]; days: ParsedDay[] };

function parseItinerary(text: string): ParsedItinerary {
  if (!text) return { headerLines: [], days: [] };

  const lines = String(text).split(/\r?\n/);
  const headerLines: string[] = [];
  const days: ParsedDay[] = [];
  let currentDay: ParsedDay | null = null;
  let inHeader = true;

  const dayRe = /^Day\s+\d+\s*[—\-–].+$/i;
  const timeRe = /^(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})\s+[-–]\s+(.+)$/;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (dayRe.test(line)) {
      inHeader = false;
      currentDay = { title: line, activities: [] };
      days.push(currentDay);
      continue;
    }

    if (inHeader) {
      headerLines.push(line);
      continue;
    }

    const tm = line.match(timeRe);
    if (tm && currentDay) {
      const rest = tm[3];
      const sepIdx = rest.indexOf(' - ');
      const place = sepIdx > -1 ? rest.slice(0, sepIdx).trim() : rest.trim();
      const desc = sepIdx > -1 ? rest.slice(sepIdx + 3).trim() : '';
      currentDay.activities.push({ start: tm[1], end: tm[2], place, desc });
      continue;
    }

    if (currentDay && currentDay.activities.length > 0) {
      const last = currentDay.activities[currentDay.activities.length - 1];
      last.desc = last.desc ? `${last.desc} ${line}` : line;
    } else if (currentDay) {
      currentDay.activities.push({ start: '', end: '', place: '', desc: line });
    }
  }

  return { headerLines, days };
}

function ItineraryView({ text }: { text: string }) {
  const { headerLines, days } = useMemo(() => parseItinerary(text), [text]);

  if (!text || (!headerLines.length && !days.length)) {
    return <Text style={styles.bodyText}>{text || ''}</Text>;
  }

  return (
    <View style={styles.itineraryView}>
      {headerLines.length > 0 ? (
        <View style={styles.itineraryHeaderBox}>
          {headerLines.map((line, i) => {
            const parts = line.split(/\s*•\s*/);
            return (
              <View key={i} style={styles.itineraryHeaderLine}>
                {parts.map((part, j) => {
                  const m = part.match(/^([^:]+):\s*(.+)$/);
                  return (
                    <View key={j} style={styles.itineraryChip}>
                      {m ? (
                        <>
                          <Text style={styles.itineraryChipKey}>{m[1]}</Text>
                          <Text style={styles.itineraryChipVal}>{m[2]}</Text>
                        </>
                      ) : (
                        <Text style={styles.itineraryChipPlain}>{part}</Text>
                      )}
                    </View>
                  );
                })}
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={styles.itineraryDays}>
        {days.map((day, i) => (
          <View key={i} style={styles.itineraryDay}>
            <View style={styles.itineraryDayTitleWrap}>
              <View style={styles.itineraryDayBar} />
              <Text style={styles.itineraryDayTitle}>{day.title}</Text>
            </View>
            <View style={styles.itineraryDayList}>
              {day.activities.map((act, j) => (
                <View key={j} style={styles.itineraryActivity}>
                  {act.start || act.end ? (
                    <View style={styles.itineraryActivityTimeRow}>
                      <View style={styles.itineraryActivityTimePill}>
                        <Text style={styles.itineraryActivityTimeText}>
                          {act.start}{act.end ? ` – ${act.end}` : ''}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                  <View style={styles.itineraryActivityBody}>
                    {act.place ? <Text style={styles.itineraryActivityPlace}>{act.place}</Text> : null}
                    {act.desc ? <Text style={styles.itineraryActivityDesc}>{act.desc}</Text> : null}
                  </View>
                </View>
              ))}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function getTodayISO() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

function isTripEnded(tripEnd?: string | null) {
  if (!tripEnd) return false;
  return tripEnd < getTodayISO();
}

function formatTripDateLine(start?: string | null, end?: string | null) {
  const left = String(start || '').trim();
  const right = String(end || '').trim();

  if (left && right) return `${left} → ${right}`;
  if (left) return left;
  if (right) return right;
  return 'No dates';
}

type FeedbackState =
  | { type: 'success' | 'error'; message: string }
  | null;

export default function SavedItinerariesScreen() {
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const isWide = width >= 860;

  const user = useAuthStore((state) => state.user);
  const loading = useItineraryStore((state) => state.loading);
  const error = useItineraryStore((state) => state.error);
  const itineraryOrder = useItineraryStore((state) => state.itineraryOrder);
  const itinerariesById = useItineraryStore((state) => state.itinerariesById);
  const selectedItineraryId = useItineraryStore((state) => state.selectedItineraryId);
  const setLoading = useItineraryStore((state) => state.setLoading);
  const setError = useItineraryStore((state) => state.setError);
  const hydrateItineraries = useItineraryStore((state) => state.hydrateItineraries);
  const selectItinerary = useItineraryStore((state) => state.selectItinerary);
  const deleteItinerary = useItineraryStore((state) => state.deleteItinerary);
  const updateItinerary = useItineraryStore((state) => state.updateItinerary);
  const clearError = useItineraryStore((state) => state.clearError);

  const setActiveItinerary = useMapStore((state) => state.setActiveItinerary);

  const sourceOrder = useNotificationsStore((state) => state.sourceOrder);
  const sourcesById = useNotificationsStore((state) => state.sourcesById);
  const setNotificationsActiveItinerary = useNotificationsStore((state) => state.setActiveItineraryId);
  const showBanner = useNotificationsStore((state) => state.showBanner);

  const [retryKey, setRetryKey] = useState(0);
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [busyReminderId, setBusyReminderId] = useState<string | null>(null);
  const [busyDoneId, setBusyDoneId] = useState<string | null>(null);
  const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);
  const [editingItinerary, setEditingItinerary] = useState(false);

  const itineraries = useMemo(() => {
    return itineraryOrder
      .map((id) => itinerariesById[id])
      .filter((item) => Boolean(item) && (!user?.uid || item?.uid === user.uid));
  }, [itineraryOrder, itinerariesById, user?.uid]);

  const selectedItinerary = useMemo(() => {
    if (!itineraries.length) return null;
    if (selectedItineraryId && itinerariesById[selectedItineraryId]) {
      return itinerariesById[selectedItineraryId];
    }
    return itineraries[0] || null;
  }, [itineraries, itinerariesById, selectedItineraryId]);

  const activeTripEnded = useMemo(
    () => isTripEnded(selectedItinerary?.tripEnd),
    [selectedItinerary?.tripEnd],
  );

  const hasReminderSource = useMemo(() => {
    if (!selectedItinerary?.id) return false;
    return sourceOrder.some((id) => sourcesById[id]?.itineraryId === selectedItinerary.id);
  }, [selectedItinerary?.id, sourceOrder, sourcesById]);

  const actionHint = useMemo(() => {
    if (!selectedItinerary) return '';
    if (activeTripEnded) return 'This trip has already ended. Edit dates to enable reminders.';
    if (!selectedItinerary.tripStart || !selectedItinerary.tripEnd) {
      return 'Reminders work best when this itinerary has clear trip dates.';
    }
    return 'Use View on Map to see stops and route flow for this itinerary.';
  }, [activeTripEnded, selectedItinerary]);

  useEffect(() => {
    if (!user?.uid) {
      hydrateItineraries([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);

    const unsubscribe = subscribeToUserItineraries(
      user.uid,
      (rows) => {
        hydrateItineraries(rows);
      },
      (message) => {
        setLoading(false);
        setError(message);
      },
    );

    return unsubscribe;
  }, [hydrateItineraries, retryKey, setError, setLoading, user?.uid]);

  async function handleEnableReminders() {
    if (!selectedItinerary) return;

    if (hasReminderSource) {
      setNotificationsActiveItinerary(selectedItinerary.id);
      navigation.navigate('Notifications' as never);
      return;
    }

    if (!user?.uid) {
      Alert.alert('Sign in required', 'Please sign in before enabling reminders.');
      return;
    }

    if (!selectedItinerary.tripStart || !selectedItinerary.tripEnd) {
      Alert.alert('Trip dates required', 'Reminders need a clear trip start and end date on this itinerary.');
      return;
    }

    setBusyReminderId(selectedItinerary.id);
    setFeedback(null);

    try {
      const result = await enableItineraryReminders({
        uid: user.uid,
        itineraryId: selectedItinerary.id,
        sourceTitle: selectedItinerary.title || 'Itinerary',
        itineraryText: selectedItinerary.text,
        tripStartISO: selectedItinerary.tripStart,
        tripEndISO: selectedItinerary.tripEnd,
        daysLabel: computeDaysLabel(selectedItinerary.tripStart, selectedItinerary.tripEnd),
      });

      if (!result.ok) {
        const message =
          result.reason === 'past-date'
            ? 'This trip has already ended. Edit the dates before enabling reminders.'
            : result.reason === 'missing-dates'
              ? 'Reminders need a clear trip date range first.'
              : 'Unable to enable reminders right now.';

        setFeedback({ type: 'error', message });
        return;
      }

      setNotificationsActiveItinerary(selectedItinerary.id);
      showBanner({
        kind: 'success',
        title: 'Reminders enabled',
        body: 'You can now manage this itinerary in Notifications.',
        itineraryId: selectedItinerary.id,
      });
      navigation.navigate('Notifications' as never);
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Unable to enable reminders right now.',
      });
    } finally {
      setBusyReminderId(null);
    }
  }

  function handleViewOnMap() {
    if (!selectedItinerary?.id) return;
    setActiveItinerary(selectedItinerary.id);
    navigation.navigate('Maps' as never);
  }

  function handleDelete() {
    if (!selectedItinerary?.id) return;

    Alert.alert(
      'Delete itinerary?',
      `Delete "${selectedItinerary.title || 'this itinerary'}"? This cannot be undone.`,
      [
        {
          text: 'Keep itinerary',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setBusyDeleteId(selectedItinerary.id);
            setFeedback(null);

            const result = await deleteItinerary(selectedItinerary.id);

            setBusyDeleteId(null);

            if (result.ok) {
              setFeedback({ type: 'success', message: 'Itinerary deleted.' });
              return;
            }

            setFeedback({ type: 'error', message: result.message });
          },
        },
      ],
    );
  }

  async function handleToggleDone() {
    if (!selectedItinerary?.id || busyDoneId === selectedItinerary.id) return;

    setBusyDoneId(selectedItinerary.id);
    setFeedback(null);

    const result = await updateItinerary(selectedItinerary.id, {
      done: !selectedItinerary.done,
    });

    setBusyDoneId(null);

    if (result.ok) {
      setFeedback({
        type: 'success',
        message: selectedItinerary.done ? 'Itinerary marked as not done.' : 'Itinerary marked as done.',
      });
      return;
    }

    setFeedback({ type: 'error', message: result.message });
  }

  return (
    <AppScreen>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Saved Itineraries</Text>
        </View>

        {error ? (
          <View style={styles.noticeError}>
            <Text style={styles.noticeTitle}>Unable to load saved itineraries</Text>
            <Text style={styles.noticeText}>{error}</Text>
            <View style={styles.noticeActions}>
              <Pressable
                onPress={() => {
                  clearError();
                  setRetryKey((value) => value + 1);
                }}
                style={({ pressed }) => [styles.miniButton, pressed ? styles.pressed : null]}
              >
                <Text style={styles.miniButtonText}>Try again</Text>
              </Pressable>
              <Pressable
                onPress={clearError}
                style={({ pressed }) => [styles.miniButton, pressed ? styles.pressed : null]}
              >
                <Text style={styles.miniButtonText}>Dismiss</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={[styles.columns, isWide ? styles.columnsWide : null]}>
          <View style={[styles.columnLeft, isWide ? styles.columnLeftWide : null]}>
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Saved Itineraries</Text>
              </View>

              <View style={styles.cardBody}>
                {!user?.uid ? (
                  <Text style={styles.emptyText}>
                    Sign in to see and save itineraries across app restarts.
                  </Text>
                ) : loading && itineraries.length === 0 ? (
                  <View style={styles.loadingState}>
                    <ActivityIndicator color="#00D084" />
                    <Text style={styles.loadingText}>Loading saved itineraries…</Text>
                  </View>
                ) : itineraries.length === 0 ? (
                  <Text style={styles.emptyText}>
                    No saved itineraries yet. Ask for an itinerary in Travel Chat, then save it.
                  </Text>
                ) : (
                  <View style={styles.list}>
                    {itineraries.map((item) => (
                      <ItineraryCard
                        key={item.id}
                        item={item}
                        selected={item.id === selectedItinerary?.id}
                        onPress={() => {
                          selectItinerary(item.id);
                          setActiveItinerary(item.id);
                          setFeedback(null);
                        }}
                      />
                    ))}
                  </View>
                )}
              </View>
            </View>
          </View>

          <View style={styles.columnRight}>
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>
                  {selectedItinerary?.title || 'Itinerary'}
                </Text>
              </View>

              <View style={styles.cardBody}>
                {!selectedItinerary ? (
                  <Text style={styles.emptyText}>Select an itinerary above.</Text>
                ) : (
                  <View style={styles.detailContent}>
                    {feedback ? (
                      <View
                        style={[
                          styles.inlineNotice,
                          feedback.type === 'error' ? styles.inlineNoticeError : styles.inlineNoticeSuccess,
                        ]}
                      >
                        <Text
                          style={[
                            styles.inlineNoticeText,
                            feedback.type === 'error'
                              ? styles.inlineNoticeTextError
                              : styles.inlineNoticeTextSuccess,
                          ]}
                        >
                          {feedback.message}
                        </Text>
                      </View>
                    ) : null}

                    <View style={styles.actionsRow}>
                      <Pressable
                        onPress={handleViewOnMap}
                        style={({ pressed }) => [styles.miniButton, pressed ? styles.pressed : null]}
                      >
                        <Text style={styles.miniButtonText}>View on Map</Text>
                      </Pressable>

                      <Pressable
                        onPress={handleEnableReminders}
                        disabled={busyReminderId === selectedItinerary.id || activeTripEnded}
                        style={({ pressed }) => [
                          styles.miniButton,
                          (busyReminderId === selectedItinerary.id || activeTripEnded) ? styles.buttonDisabled : null,
                          pressed ? styles.pressed : null,
                        ]}
                      >
                        {busyReminderId === selectedItinerary.id ? (
                          <ActivityIndicator color="#1F2937" size="small" />
                        ) : (
                          <Text style={styles.miniButtonText}>
                            {hasReminderSource ? 'Manage reminders' : 'Enable reminders'}
                          </Text>
                        )}
                      </Pressable>

                      <Pressable
                        onPress={() => setEditingItinerary(true)}
                        style={({ pressed }) => [styles.miniButton, pressed ? styles.pressed : null]}
                      >
                        <Text style={styles.miniButtonText}>Edit</Text>
                      </Pressable>

                      <Pressable
                        onPress={handleToggleDone}
                        disabled={busyDoneId === selectedItinerary.id}
                        style={({ pressed }) => [
                          styles.miniButton,
                          busyDoneId === selectedItinerary.id ? styles.buttonDisabled : null,
                          pressed ? styles.pressed : null,
                        ]}
                      >
                        {busyDoneId === selectedItinerary.id ? (
                          <ActivityIndicator color="#1F2937" size="small" />
                        ) : (
                          <Text style={styles.miniButtonText}>
                            {selectedItinerary.done ? 'Mark not done' : 'Mark done'}
                          </Text>
                        )}
                      </Pressable>

                      <Pressable
                        onPress={handleDelete}
                        disabled={busyDeleteId === selectedItinerary.id}
                        style={({ pressed }) => [
                          styles.miniButton,
                          styles.dangerButton,
                          busyDeleteId === selectedItinerary.id ? styles.buttonDisabled : null,
                          pressed ? styles.pressed : null,
                        ]}
                      >
                        {busyDeleteId === selectedItinerary.id ? (
                          <ActivityIndicator color="#FF5A4F" size="small" />
                        ) : (
                          <Text style={styles.dangerButtonText}>Delete</Text>
                        )}
                      </Pressable>
                    </View>

                    <Text style={styles.hintText}>{actionHint}</Text>

                    <View style={styles.detailMetaWrap}>
                      {computeDaysLabel(selectedItinerary.tripStart, selectedItinerary.tripEnd) ? (
                        <View style={styles.metaPill}>
                          <Text style={styles.metaPillText}>
                            {computeDaysLabel(selectedItinerary.tripStart, selectedItinerary.tripEnd)}
                          </Text>
                        </View>
                      ) : null}

                      {selectedItinerary.done ? (
                        <View style={styles.metaPill}>
                          <Text style={styles.metaPillText}>Done</Text>
                        </View>
                      ) : null}

                      {isTripEnded(selectedItinerary.tripEnd) ? (
                        <View style={styles.metaPill}>
                          <Text style={styles.metaPillText}>Ended</Text>
                        </View>
                      ) : null}
                    </View>

                    <Text style={styles.dateLine}>
                      {formatTripDateLine(selectedItinerary.tripStart, selectedItinerary.tripEnd)}
                    </Text>

                    <View style={styles.itineraryBodyCard}>
                      <ScrollView
                        style={styles.textScroll}
                        contentContainerStyle={styles.textScrollContent}
                        nestedScrollEnabled
                      >
                        <ItineraryView text={selectedItinerary.text || ''} />
                      </ScrollView>
                    </View>
                  </View>
                )}
              </View>
            </View>
          </View>
        </View>
      </ScrollView>

      {selectedItinerary ? (
        <EditItineraryModal
          visible={editingItinerary}
          itinerary={selectedItinerary}
          onSave={async (updates) => {
            return updateItinerary(selectedItinerary.id, updates);
          }}
          onClose={() => setEditingItinerary(false)}
        />
      ) : null}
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
    alignItems: 'stretch',
  },
  columnLeft: {
    width: '100%',
  },
  columnLeftWide: {
    width: 360,
    flexShrink: 0,
  },
  columnRight: {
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
  list: {
    gap: 10,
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
  emptyText: {
    color: '#6B7280',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
  },
  detailContent: {
    gap: 12,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  miniButton: {
    minHeight: 38,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  miniButtonText: {
    color: '#1F2937',
    fontSize: 13,
    fontWeight: '900',
  },
  dangerButton: {
    backgroundColor: '#FFF8F7',
    borderColor: 'rgba(255, 90, 79, 0.35)',
  },
  dangerButtonText: {
    color: '#FF5A4F',
    fontSize: 13,
    fontWeight: '900',
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  hintText: {
    color: '#6B7280',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  detailMetaWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaPill: {
    minHeight: 28,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#F1F3F5',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  metaPillText: {
    color: '#374151',
    fontSize: 12,
    fontWeight: '900',
  },
  dateLine: {
    color: '#6B7280',
    fontSize: 14,
    fontWeight: '800',
  },
  itineraryBodyCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    minHeight: 240,
    maxHeight: 460,
  },
  textScroll: {
    width: '100%',
  },
  textScrollContent: {
    padding: 14,
  },
  bodyText: {
    color: '#2B2B2B',
    fontSize: 15,
    lineHeight: 28,
    fontWeight: '500',
    fontFamily: 'monospace',
  },
  itineraryView: {
    gap: 20,
  },
  itineraryHeaderBox: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(0, 208, 132, 0.28)',
    backgroundColor: 'rgba(0, 208, 132, 0.10)',
    padding: 14,
    gap: 10,
  },
  itineraryHeaderLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  itineraryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D7DDE5',
  },
  itineraryChipKey: {
    fontSize: 11,
    fontWeight: '700',
    color: '#166534',
    textTransform: 'capitalize',
  },
  itineraryChipVal: {
    fontSize: 11,
    color: '#1A1A1A',
  },
  itineraryChipPlain: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1A1A1A',
  },
  itineraryDays: {
    gap: 18,
  },
  itineraryDay: {
    gap: 8,
  },
  itineraryDayTitleWrap: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(0, 208, 132, 0.10)',
    overflow: 'hidden',
  },
  itineraryDayBar: {
    width: 3,
    backgroundColor: '#00D084',
    borderRadius: 2,
  },
  itineraryDayTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1A1A1A',
    flex: 1,
    paddingVertical: 4,
  },
  itineraryDayList: {
    gap: 10,
  },
  itineraryActivity: {
    borderWidth: 1,
    borderColor: '#D7DDE5',
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    padding: 14,
    gap: 8,
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  itineraryActivityTimeRow: {
    flexDirection: 'row',
  },
  itineraryActivityTimePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 208, 132, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(0, 208, 132, 0.28)',
    alignSelf: 'flex-start',
  },
  itineraryActivityTimeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#166534',
    letterSpacing: 0.4,
  },
  itineraryActivityBody: {
    gap: 4,
  },
  itineraryActivityPlace: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1A1A1A',
  },
  itineraryActivityDesc: {
    fontSize: 13,
    lineHeight: 20,
    color: '#6B7280',
  },
  inlineNotice: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inlineNoticeError: {
    backgroundColor: '#FFF7ED',
    borderColor: '#F3C78A',
  },
  inlineNoticeSuccess: {
    backgroundColor: '#F0FFF7',
    borderColor: 'rgba(0, 208, 132, 0.35)',
  },
  inlineNoticeText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
  },
  inlineNoticeTextError: {
    color: '#B45309',
  },
  inlineNoticeTextSuccess: {
    color: '#0F8A5F',
  },
  noticeError: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F3C78A',
    backgroundColor: '#FFF7ED',
    padding: 14,
    gap: 10,
  },
  noticeTitle: {
    color: '#B45309',
    fontSize: 15,
    fontWeight: '900',
  },
  noticeText: {
    color: '#92400E',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  noticeActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  pressed: {
    opacity: 0.84,
  },
});