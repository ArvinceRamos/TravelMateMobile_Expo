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
        placeholderTextColor="#9CA3AF"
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
              <ActivityIndicator color="#10E58A" size="small" />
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
                style={({ pressed }) => [
                  styles.item,
                  index > 0 ? styles.itemBorder : null,
                  pressed ? styles.pressed : null,
                ]}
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
    gap: 6,
  },
  label: {
    color: '#6B7280',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  input: {
    minHeight: 44,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    color: '#111827',
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: '600',
  },
  inputDisabled: {
    opacity: 0.7,
  },
  dropdown: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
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
    color: '#6B7280',
    fontSize: 13,
    padding: theme.spacing.md,
    lineHeight: 18,
    fontWeight: '600',
  },
  item: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 12,
  },
  itemBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#D7DDE5',
  },
  itemTitle: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '800',
  },
  itemSubtitle: {
    color: '#6B7280',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 17,
    fontWeight: '600',
  },
  pressed: {
    backgroundColor: 'rgba(16, 229, 138, 0.08)',
  },
});