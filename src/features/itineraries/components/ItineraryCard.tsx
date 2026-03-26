import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../../../config/theme';
import type { SavedItineraryRecord } from '../../../store/itinerary.store';

function formatDateLabel(startISO: string | null, endISO: string | null): string | null {
  if (!startISO || !endISO) return null;

  const start = new Date(`${startISO}T00:00:00`);
  const end = new Date(`${endISO}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;

  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  const startMonth = start.toLocaleString(undefined, { month: 'short' });
  const endMonth = end.toLocaleString(undefined, { month: 'short' });

  if (sameMonth) {
    return `${startMonth} ${start.getDate()}–${end.getDate()}, ${end.getFullYear()}`;
  }

  return `${startMonth} ${start.getDate()} – ${endMonth} ${end.getDate()}, ${end.getFullYear()}`;
}

function formatDaysLabel(startISO: string | null, endISO: string | null): string | null {
  if (!startISO || !endISO) return null;

  const start = new Date(`${startISO}T00:00:00`);
  const end = new Date(`${endISO}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;

  const diffMs = end.getTime() - start.getTime();
  const days = Math.max(1, Math.round(diffMs / (24 * 60 * 60 * 1000)) + 1);
  return `${days} day${days > 1 ? 's' : ''}`;
}

export default function ItineraryCard({
  item,
  selected,
  onPress,
}: {
  item: SavedItineraryRecord;
  selected?: boolean;
  onPress: () => void;
}) {
  const daysLabel = formatDaysLabel(item.tripStart, item.tripEnd);
  const dateLabel = formatDateLabel(item.tripStart, item.tripEnd);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        selected ? styles.cardSelected : null,
        pressed ? styles.pressed : null,
      ]}
    >
      <View style={styles.headerRow}>
        <Text style={styles.title} numberOfLines={2}>
          {item.title}
        </Text>
        {selected ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Open</Text>
          </View>
        ) : null}
      </View>

      {daysLabel || dateLabel ? (
        <View style={styles.metaRow}>
          {daysLabel ? (
            <View style={styles.metaChip}>
              <Text style={styles.metaChipText}>{daysLabel}</Text>
            </View>
          ) : null}
          {dateLabel ? (
            <View style={styles.metaChip}>
              <Text style={styles.metaChipText}>{dateLabel}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <Text style={styles.promptLabel}>Request</Text>
      <Text style={styles.prompt} numberOfLines={2}>
        {item.prompt || 'Saved from travel chat'}
      </Text>
      <Text numberOfLines={5} style={styles.preview}>
        {item.text}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    gap: theme.spacing.sm,
    ...theme.shadow.soft,
  },
  cardSelected: {
    borderColor: theme.colors.borderStrong,
    backgroundColor: theme.colors.surfaceSoft,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  title: {
    flex: 1,
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '800',
    lineHeight: 22,
  },
  badge: {
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.primarySoft,
    borderWidth: 1,
    borderColor: theme.colors.borderStrong,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 6,
  },
  badgeText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '800',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  metaChip: {
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 7,
  },
  metaChipText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  promptLabel: {
    color: theme.colors.primary,
    fontSize: theme.fontSize.xs,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  prompt: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 19,
  },
  preview: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  pressed: {
    opacity: 0.84,
  },
});