import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AppScreen from '../../../components/common/AppScreen';
import { theme } from '../../../config/theme';
import { useAuthStore } from '../../auth/store/auth.store';
import ItineraryCard from '../components/ItineraryCard';
import ItineraryDetailScreen from './ItineraryDetailScreen';
import { subscribeToUserItineraries } from '../../../services/firebase/itinerary.service';
import { useItineraryStore } from '../../../store/itinerary.store';
import { useMapStore } from '../../../store/map.store';

export default function SavedItinerariesScreen() {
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
  const clearError = useItineraryStore((state) => state.clearError);
  const setActiveItinerary = useMapStore((state) => state.setActiveItinerary);
  const [retryKey, setRetryKey] = useState(0);

  const itineraries = useMemo(() => {
    return itineraryOrder
      .map((id) => itinerariesById[id])
      .filter((item) => Boolean(item) && (!user?.uid || item?.uid === user.uid));
  }, [itineraryOrder, itinerariesById, user?.uid]);

  const selectedItinerary = selectedItineraryId ? itinerariesById[selectedItineraryId] || null : null;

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

  if (selectedItinerary) {
    return (
      <AppScreen>
        <ItineraryDetailScreen
          itinerary={selectedItinerary}
          onBack={() => selectItinerary(null)}
          onDelete={deleteItinerary}
        />
      </AppScreen>
    );
  }

  return (
    <AppScreen>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.heroCard}>
          <Text style={styles.eyebrow}>Phase 7</Text>
          <Text style={styles.title}>Saved itineraries</Text>
          <Text style={styles.subtitle}>
            Save real itinerary replies from Travel Chat, reopen them later, and keep titles aligned with the web logic.
          </Text>
        </View>

        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorTitle}>Unable to load saved itineraries</Text>
            <Text style={styles.errorText}>{error}</Text>
            <View style={styles.errorActions}>
              <Pressable
                onPress={() => {
                  clearError();
                  setRetryKey((value) => value + 1);
                }}
                style={({ pressed }) => [styles.secondaryButton, pressed ? styles.pressed : null]}
              >
                <Text style={styles.secondaryButtonText}>Try again</Text>
              </Pressable>
              <Pressable onPress={clearError} style={({ pressed }) => [styles.secondaryButton, pressed ? styles.pressed : null]}>
                <Text style={styles.secondaryButtonText}>Dismiss</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={styles.sectionCard}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.sectionTitle}>Your itinerary library</Text>
              <Text style={styles.metaText}>{itineraries.length} saved</Text>
            </View>
          </View>

          {!user?.uid ? (
            <Text style={styles.emptyText}>Sign in to see and save itineraries across app restarts.</Text>
          ) : loading && itineraries.length === 0 ? (
            <View style={styles.loadingState}>
              <ActivityIndicator color={theme.colors.primary} />
              <Text style={styles.loadingText}>Loading saved itineraries…</Text>
            </View>
          ) : itineraries.length === 0 ? (
            <Text style={styles.emptyText}>
              No saved itineraries yet. Open Travel Chat, generate a multi-day itinerary, then tap Save itinerary.
            </Text>
          ) : (
            <View style={styles.list}>
              {itineraries.map((item) => (
                <ItineraryCard
                  key={item.id}
                  item={item}
                  selected={item.id === selectedItineraryId}
                  onPress={() => {
                    selectItinerary(item.id);
                    setActiveItinerary(item.id);
                  }}
                />
              ))}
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
  },
  heroCard: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.xl,
    gap: theme.spacing.sm,
    ...theme.shadow.card,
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
    fontSize: theme.fontSize.xl,
    fontWeight: '800',
  },
  subtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
    lineHeight: 22,
  },
  sectionCard: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  sectionTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.lg,
    fontWeight: '800',
  },
  metaText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    marginTop: 2,
  },
  list: {
    gap: theme.spacing.md,
  },
  emptyText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
    lineHeight: 22,
  },
  loadingState: {
    minHeight: 180,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
  },
  loadingText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
  },
  errorCard: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.danger,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    gap: theme.spacing.sm,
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
  errorActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  secondaryButton: {
    alignSelf: 'flex-start',
    minHeight: 38,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.82,
  },
});