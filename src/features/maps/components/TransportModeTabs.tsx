import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../../../config/theme';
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
    <View style={styles.row}>
      {OPTIONS.map((option) => {
        const active = option.key === value;

        return (
          <Pressable
            key={option.key}
            onPress={() => onChange(option.key)}
            style={({ pressed }) => [styles.button, active ? styles.buttonActive : null, pressed ? styles.pressed : null]}
          >
            <Text style={[styles.buttonText, active ? styles.buttonTextActive : null]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  button: {
    minHeight: 38,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    paddingHorizontal: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonActive: {
    borderColor: theme.colors.primary,
    backgroundColor: '#17365B',
  },
  buttonText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  buttonTextActive: {
    color: theme.colors.text,
  },
  pressed: {
    opacity: 0.82,
  },
});