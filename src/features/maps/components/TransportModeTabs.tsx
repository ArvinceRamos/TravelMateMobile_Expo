import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { TransportMode } from '../../../services/api/maps';

const OPTIONS: Array<{ key: TransportMode; label: string }> = [
  { key: 'drive', label: 'Drive' },
  { key: 'walk', label: 'Walk' },
  { key: 'bike', label: 'Bike' },
  { key: 'transit', label: 'Transit' },
];

export default function TransportModeTabs({
  value,
  onChange,
}: {
  value: TransportMode;
  onChange: (mode: TransportMode) => void;
}) {
  return (
    <View style={styles.shell}>
      {OPTIONS.map((option) => {
        const active = option.key === value;

        return (
          <Pressable
            key={option.key}
            onPress={() => onChange(option.key)}
            style={({ pressed }) => [
              styles.button,
              active ? styles.buttonActive : null,
              pressed ? styles.pressed : null,
            ]}
          >
            <Text style={[styles.buttonText, active ? styles.buttonTextActive : null]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#EEF2F5',
  },
  button: {
    minHeight: 38,
    minWidth: 68,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: 'transparent',
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonActive: {
    backgroundColor: 'rgba(16, 229, 138, 0.16)',
    borderColor: 'rgba(16, 229, 138, 0.55)',
  },
  buttonText: {
    color: '#374151',
    fontSize: 12,
    fontWeight: '800',
  },
  buttonTextActive: {
    color: '#111827',
  },
  pressed: {
    opacity: 0.84,
  },
});