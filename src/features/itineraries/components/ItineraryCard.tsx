import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { SavedItineraryRecord } from '../../../store/itinerary.store';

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

export default function ItineraryCard({
  item,
  selected,
  onPress,
}: {
  item: SavedItineraryRecord;
  selected?: boolean;
  onPress: () => void;
}) {
  const ended = isTripEnded(item.tripEnd);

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
        <Text style={[styles.title, item.done ? styles.titleDone : null]} numberOfLines={2}>
          {item.title || 'Saved itinerary'}
        </Text>

        <View style={styles.badges}>
          {item.done ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>Done</Text>
            </View>
          ) : null}

          {ended ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>Ended</Text>
            </View>
          ) : null}
        </View>
      </View>

      <Text style={styles.dateText} numberOfLines={1}>
        {item.tripStart && item.tripEnd ? `${item.tripStart} → ${item.tripEnd}` : 'No dates'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 12,
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  cardSelected: {
    borderColor: 'rgba(0, 208, 132, 0.75)',
    backgroundColor: '#F3FFFA',
    shadowColor: '#00D084',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
    elevation: 3,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 4,
  },
  title: {
    flex: 1,
    color: '#1A1A1A',
    fontSize: 15,
    fontWeight: '900',
    lineHeight: 21,
  },
  titleDone: {
    textDecorationLine: 'line-through',
    opacity: 0.7,
  },
  badges: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  badge: {
    minHeight: 24,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#F1F3F5',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  badgeText: {
    color: '#2B2B2B',
    fontSize: 11,
    fontWeight: '900',
  },
  dateText: {
    color: '#667085',
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 18,
  },
  pressed: {
    opacity: 0.86,
  },
});