import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { theme } from '../../../config/theme';
import type { LatLng, PlaceSuggestion } from '../../../services/api/maps';
import { searchPlaces } from '../../../services/api/maps';

export default function PlaceSearchInput({
  label,
  placeholder,
  value,
  onChangeText,
  onSelect,
  bias,
  disabled = false,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (value: string) => void;
  onSelect: (item: PlaceSuggestion) => void;
  bias?: LatLng | null;
  disabled?: boolean;
}) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestRef = useRef(0);
  const [items, setItems] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const query = String(value || '').trim();

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    if (!query || disabled) {
      setItems([]);
      setLoading(false);
      setError('');
      return;
    }

    timerRef.current = setTimeout(async () => {
      const requestId = ++requestRef.current;
      setLoading(true);
      setError('');

      try {
        const result = await searchPlaces(query, { bias: bias || null });
        if (requestId !== requestRef.current) return;
        setItems(result);
      } catch (err) {
        if (requestId !== requestRef.current) return;
        setItems([]);
        setError(err instanceof Error ? err.message : 'Place search failed.');
      } finally {
        if (requestId === requestRef.current) {
          setLoading(false);
        }
      }
    }, 220);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [bias, disabled, value]);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textMuted}
        onChangeText={(next) => {
          onChangeText(next);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        editable={!disabled}
        style={[styles.input, disabled ? styles.inputDisabled : null]}
      />

      {open && !disabled ? (
        <View style={styles.dropdown}>
          {loading ? (
            <View style={styles.statusRow}>
              <ActivityIndicator color={theme.colors.primary} size="small" />
              <Text style={styles.statusText}>Searching places…</Text>
            </View>
          ) : error ? (
            <Text style={styles.statusText}>{error}</Text>
          ) : items.length === 0 && value.trim() ? (
            <Text style={styles.statusText}>No matches yet.</Text>
          ) : (
            items.map((item, index) => (
              <Pressable
                key={item.id}
                onPress={() => {
                  onSelect(item);
                  setOpen(false);
                }}
                style={({ pressed }) => [styles.item, index > 0 ? styles.itemBorder : null, pressed ? styles.pressed : null]}
              >
                <Text style={styles.itemTitle}>{item.title}</Text>
                {!!item.subtitle && <Text style={styles.itemSubtitle}>{item.subtitle}</Text>}
              </Pressable>
            ))
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: theme.spacing.sm,
  },
  label: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  input: {
    minHeight: 50,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    color: theme.colors.text,
    paddingHorizontal: theme.spacing.md,
    fontSize: theme.fontSize.md,
  },
  inputDisabled: {
    opacity: 0.7,
  },
  dropdown: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    overflow: 'hidden',
    ...theme.shadow.soft,
  },
  statusRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
  },
  statusText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    padding: theme.spacing.md,
    lineHeight: 20,
  },
  item: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md,
  },
  itemBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },
  itemTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  itemSubtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    marginTop: 4,
    lineHeight: 18,
  },
  pressed: {
    opacity: 0.84,
  },
});