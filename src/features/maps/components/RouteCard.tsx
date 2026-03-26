import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../../../config/theme';
import type { RouteResult } from '../../../services/api/maps';

export default function RouteCard({
  route,
  error,
  loading,
  onClear,
}: {
  route: RouteResult | null;
  error: string | null;
  loading: boolean;
  onClear: () => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>Route preview</Text>
          <Text style={styles.subtitle}>
            {loading
              ? 'Building the current route…'
              : route
                ? `${route.durationText}${route.distanceText ? ` • ${route.distanceText}` : ''}`
                : 'Choose origin and destination to build a route.'}
          </Text>
        </View>
        <Pressable onPress={onClear} style={({ pressed }) => [styles.clearButton, pressed ? styles.pressed : null]}>
          <Text style={styles.clearButtonText}>Clear</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {route?.notice ? <Text style={styles.noticeText}>{route.notice}</Text> : null}

      {route ? (
        <View style={styles.metaGrid}>
          <View style={styles.metaBox}>
            <Text style={styles.metaLabel}>ETA</Text>
            <Text style={styles.metaValue}>{route.durationText || '—'}</Text>
          </View>
          <View style={styles.metaBox}>
            <Text style={styles.metaLabel}>Arrival</Text>
            <Text style={styles.metaValue}>{route.arrivalText || '—'}</Text>
          </View>
          <View style={styles.metaBox}>
            <Text style={styles.metaLabel}>From</Text>
            <Text style={styles.metaValue} numberOfLines={2}>{route.startAddress || 'Selected origin'}</Text>
          </View>
          <View style={styles.metaBox}>
            <Text style={styles.metaLabel}>To</Text>
            <Text style={styles.metaValue} numberOfLines={2}>{route.endAddress || 'Selected destination'}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
    ...theme.shadow.card,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
  },
  title: {
    color: theme.colors.text,
    fontSize: theme.fontSize.lg,
    fontWeight: '800',
  },
  subtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    marginTop: 4,
    lineHeight: 20,
  },
  clearButton: {
    minHeight: 38,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
  },
  clearButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '800',
  },
  errorText: {
    color: theme.colors.danger,
    fontSize: theme.fontSize.sm,
    lineHeight: 18,
  },
  noticeText: {
    color: theme.colors.warning,
    fontSize: theme.fontSize.sm,
    lineHeight: 18,
  },
  metaGrid: {
    gap: theme.spacing.sm,
  },
  metaBox: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    padding: theme.spacing.md,
    gap: 4,
  },
  metaLabel: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  metaValue: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.82,
  },
});