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
                        onPress={() => setEditingItinerary(true)}
                        style={({ pressed }) => [styles.miniButton, pressed ? styles.pressed : null]}
                      >
                        <Text style={styles.miniButtonText}>Edit</Text>
                      </Pressable>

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
                        <Text style={styles.bodyText}>{selectedItinerary.text || ''}</Text>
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