// src/features/itineraries/screens/ItineraryDetailScreen.tsx
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { theme } from '../../../config/theme';
import { computeDaysLabel } from '../../../core/logic/dateTime';
import type { SavedItineraryRecord } from '../../../store/itinerary.store';
import { useMapStore } from '../../../store/map.store';
import { useAuthStore } from '../../auth/store/auth.store';
import { enableItineraryReminders } from '../../../services/firebase/notifications.service';
import { useNotificationsStore } from '../../../store/notifications.store';
import EditItineraryModal from '../components/EditItineraryModal';

type Props = {
  itinerary: SavedItineraryRecord;
  onBack: () => void;
  onDelete: (itineraryId: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  onEdit?: (itineraryId: string, updates: { title: string; tripStart: string | null; tripEnd: string | null; text: string }) => Promise<{ ok: true } | { ok: false; message: string }>;
};

function formatTimestamp(value: number): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export default function ItineraryDetailScreen({ itinerary, onBack, onDelete, onEdit }: Props) {
  const navigation = useNavigation();
  const user = useAuthStore((state) => state.user);
  const setActiveItinerary = useMapStore((state) => state.setActiveItinerary);
  const sourceOrder = useNotificationsStore((state) => state.sourceOrder);
  const sourcesById = useNotificationsStore((state) => state.sourcesById);
  const setNotificationsActiveItinerary = useNotificationsStore((state) => state.setActiveItineraryId);
  const showBanner = useNotificationsStore((state) => state.showBanner);
  const [deleting, setDeleting] = useState(false);
  const [enablingReminders, setEnablingReminders] = useState(false);
  const [editingVisible, setEditingVisible] = useState(false);

  const createdLabel = useMemo(() => formatTimestamp(itinerary.createdAt), [itinerary.createdAt]);
  const updatedLabel = useMemo(() => formatTimestamp(itinerary.updatedAt), [itinerary.updatedAt]);
  const daysLabel = useMemo(() => computeDaysLabel(itinerary.tripStart, itinerary.tripEnd), [itinerary.tripEnd, itinerary.tripStart]);

  const hasReminderSource = useMemo(
    () => sourceOrder.some((id) => sourcesById[id]?.itineraryId === itinerary.id),
    [itinerary.id, sourceOrder, sourcesById],
  );

  function handleDelete() {
    Alert.alert('Delete itinerary?', 'This will remove it from your saved itineraries.', [
      {
        text: 'Cancel',
        style: 'cancel',
      },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          const result = await onDelete(itinerary.id);
          setDeleting(false);

          if (result.ok) {
            onBack();
            return;
          }

          Alert.alert('Unable to delete', result.message);
        },
      },
    ]);
  }

  async function handleReminders() {
    if (hasReminderSource) {
      setNotificationsActiveItinerary(itinerary.id);
      navigation.navigate('Notifications' as never);
      return;
    }

    if (!user?.uid) {
      Alert.alert('Sign in required', 'Please sign in before enabling reminders.');
      return;
    }

    if (!itinerary.tripStart || !itinerary.tripEnd) {
      Alert.alert('Trip dates required', 'Reminders need a clear trip start and end date on this itinerary.');
      return;
    }

    setEnablingReminders(true);

    try {
      const result = await enableItineraryReminders({
        uid: user.uid,
        itineraryId: itinerary.id,
        sourceTitle: itinerary.title || 'Itinerary',
        itineraryText: itinerary.text,
        tripStartISO: itinerary.tripStart,
        tripEndISO: itinerary.tripEnd,
        daysLabel,
      });

      if (!result.ok) {
        const message = result.reason === 'past-date'
          ? 'This trip has already ended. Edit the dates before enabling reminders.'
          : result.reason === 'missing-dates'
            ? 'Reminders need a clear trip date range first.'
            : 'Unable to enable reminders right now.';
        Alert.alert('Could not enable reminders', message);
        return;
      }

      setNotificationsActiveItinerary(itinerary.id);
      showBanner({
        kind: 'success',
        title: 'Reminders enabled',
        body: 'You can now manage push permission, token registration, and reminder history in Notifications.',
        itineraryId: itinerary.id,
      });
      navigation.navigate('Notifications' as never);
    } catch (error) {
      Alert.alert('Could not enable reminders', error instanceof Error ? error.message : 'Unable to enable reminders right now.');
    } finally {
      setEnablingReminders(false);
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable onPress={onBack} style={({ pressed }) => [styles.backButton, pressed ? styles.pressed : null]}>
          <Text style={styles.backButtonText}>‹ Saved itineraries</Text>
        </Pressable>
        <View style={styles.headerActions}>
          {onEdit ? (
            <Pressable
              onPress={() => setEditingVisible(true)}
              style={({ pressed }) => [styles.mapButton, pressed ? styles.pressed : null]}
            >
              <Text style={styles.mapButtonText}>Edit</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={handleReminders}
            disabled={enablingReminders}
            style={({ pressed }) => [styles.reminderButton, pressed && !enablingReminders ? styles.pressed : null, enablingReminders ? styles.reminderButtonDisabled : null]}
          >
            {enablingReminders ? <ActivityIndicator color={theme.colors.text} /> : <Text style={styles.reminderButtonText}>{hasReminderSource ? 'Manage reminders' : 'Enable reminders'}</Text>}
          </Pressable>
          <Pressable
            onPress={() => {
              setActiveItinerary(itinerary.id);
              navigation.navigate('Maps' as never);
            }}
            style={({ pressed }) => [styles.mapButton, pressed ? styles.pressed : null]}
          >
            <Text style={styles.mapButtonText}>Open in Maps</Text>
          </Pressable>
          <Pressable
            onPress={handleDelete}
            disabled={deleting}
            style={({ pressed }) => [styles.deleteButton, pressed && !deleting ? styles.pressed : null, deleting ? styles.deleteButtonDisabled : null]}
          >
            {deleting ? <ActivityIndicator color={theme.colors.text} /> : <Text style={styles.deleteButtonText}>Delete</Text>}
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heroCard}>
          <Text style={styles.title}>{itinerary.title}</Text>

          <View style={styles.metaRow}>
            {daysLabel ? (
              <View style={styles.metaChip}>
                <Text style={styles.metaChipText}>{daysLabel}</Text>
              </View>
            ) : null}
            {itinerary.tripStart && itinerary.tripEnd ? (
              <View style={styles.metaChip}>
                <Text style={styles.metaChipText}>
                  {itinerary.tripStart} → {itinerary.tripEnd}
                </Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.promptLabel}>Request</Text>
          <Text style={styles.promptText}>{itinerary.prompt || 'Saved from travel chat'}</Text>

          {createdLabel ? (
            <Text style={styles.timestampText}>Saved {createdLabel}</Text>
          ) : null}
          {updatedLabel && updatedLabel !== createdLabel ? (
            <Text style={styles.timestampText}>Updated {updatedLabel}</Text>
          ) : null}
        </View>

        <View style={styles.bodyCard}>
          <Text style={styles.sectionTitle}>Itinerary details</Text>
          <Text style={styles.bodyText}>{itinerary.text}</Text>
        </View>
      </ScrollView>

      {onEdit ? (
        <EditItineraryModal
          visible={editingVisible}
          itinerary={itinerary}
          onSave={async (updates) => onEdit(itinerary.id, updates)}
          onClose={() => setEditingVisible(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.md,
    backgroundColor: theme.colors.background,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  backButton: {
    paddingVertical: theme.spacing.sm,
    paddingRight: theme.spacing.sm,
  },
  backButtonText: {
    color: theme.colors.primary,
    fontSize: theme.fontSize.md,
    fontWeight: '800',
  },
  headerActions: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    flex: 1,
  },
  reminderButton: {
    minWidth: 130,
    minHeight: 40,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
  },
  reminderButtonDisabled: {
    opacity: 0.7,
  },
  reminderButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  mapButton: {
    minWidth: 110,
    minHeight: 40,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
  },
  mapButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  deleteButton: {
    minWidth: 92,
    minHeight: 40,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
  },
  deleteButtonDisabled: {
    opacity: 0.7,
  },
  deleteButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  content: {
    padding: theme.spacing.lg,
    gap: theme.spacing.lg,
    width: '100%',
    maxWidth: theme.layout.contentMaxWidth,
    alignSelf: 'center',
  },
  heroCard: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.xl,
    gap: theme.spacing.md,
    ...theme.shadow.card,
  },
  title: {
    color: theme.colors.text,
    fontSize: theme.fontSize.xl,
    fontWeight: '700',
    lineHeight: 32,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  metaChip: {
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 6,
  },
  metaChipText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    fontWeight: '600',
  },
  promptLabel: {
    color: theme.colors.primary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  promptText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    lineHeight: 22,
  },
  timestampText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
  },
  bodyCard: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
    ...theme.shadow.card,
  },
  sectionTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.lg,
    fontWeight: '700',
  },
  bodyText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    lineHeight: 24,
  },
  pressed: {
    opacity: 0.82,
  },
});