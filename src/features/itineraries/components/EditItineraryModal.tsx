import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { SavedItineraryRecord } from '../../../store/itinerary.store';

type Props = {
  visible: boolean;
  itinerary: SavedItineraryRecord;
  onSave: (updates: {
    title: string;
    tripStart: string | null;
    tripEnd: string | null;
    text: string;
  }) => Promise<{ ok: true } | { ok: false; message: string }>;
  onClose: () => void;
};

type DayDraft = {
  id: string;
  title: string;
  body: string;
};

let dayIdCounter = 0;
function makeDayId() {
  dayIdCounter += 1;
  return `day-${Date.now()}-${dayIdCounter}`;
}

function parseEditDraft(text: string): { base: string; style: string; budget: string; days: DayDraft[] } {
  const lines = String(text || '').split(/\r?\n/);
  let base = '';
  let style = '';
  let budget = '';
  const days: DayDraft[] = [];
  let currentDay: DayDraft | null = null;

  const dayRe = /^Day\s+\d+\s*[—\-–].+$/i;

  for (const raw of lines) {
    const line = raw.trim();

    if (dayRe.test(line)) {
      currentDay = { id: makeDayId(), title: line, body: '' };
      days.push(currentDay);
      continue;
    }

    if (currentDay) {
      currentDay.body = currentDay.body ? `${currentDay.body}\n${raw}` : raw;
      continue;
    }

    if (line) {
      const parts = line.split(/\s*•\s*/);
      for (const part of parts) {
        const m = part.match(/^([^:]+):\s*(.+)$/);
        if (m) {
          const key = m[1].trim().toLowerCase();
          const value = m[2].trim();
          if (key === 'base') base = value;
          else if (key === 'style') style = value;
          else if (key === 'budget') budget = value;
        }
      }
    }
  }

  days.forEach((d) => {
    d.body = d.body.replace(/\s+$/g, '');
  });

  return { base, style, budget, days };
}

function serializeEditDraft(opts: {
  title: string;
  tripStart: string;
  tripEnd: string;
  base: string;
  style: string;
  budget: string;
  days: DayDraft[];
}): string {
  const out: string[] = [];

  if (opts.title) out.push(opts.title);

  if (opts.tripStart && opts.tripEnd) {
    out.push(`Trip dates: ${opts.tripStart} to ${opts.tripEnd}`);
  }

  const headerParts: string[] = [];
  if (opts.base) headerParts.push(`Base: ${opts.base}`);
  if (opts.style) headerParts.push(`Style: ${opts.style}`);
  if (opts.budget) headerParts.push(`Budget: ${opts.budget}`);
  if (headerParts.length) out.push(headerParts.join(' • '));

  for (const d of opts.days) {
    const t = d.title.trim();
    const b = d.body.trim();
    if (t) out.push(t);
    if (b) out.push(b);
  }

  return out.join('\n');
}

export default function EditItineraryModal({
  visible,
  itinerary,
  onSave,
  onClose,
}: Props) {
  const [title, setTitle] = useState('');
  const [tripStart, setTripStart] = useState('');
  const [tripEnd, setTripEnd] = useState('');
  const [base, setBase] = useState('');
  const [tripStyle, setTripStyle] = useState('');
  const [budget, setBudget] = useState('');
  const [days, setDays] = useState<DayDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);


  useEffect(() => {
    if (visible && itinerary) {
      const parsed = parseEditDraft(itinerary.text || '');
      setTitle(itinerary.title || '');
      setTripStart(itinerary.tripStart || '');
      setTripEnd(itinerary.tripEnd || '');
      setBase(parsed.base);
      setTripStyle(parsed.style);
      setBudget(parsed.budget);
      setDays(parsed.days);
      setError(null);
      setSaving(false);
    }
  }, [visible, itinerary]);

  async function handleSave() {
    const trimmedTitle = title.trim();
    const serialized = serializeEditDraft({
      title: trimmedTitle,
      tripStart: tripStart.trim(),
      tripEnd: tripEnd.trim(),
      base: base.trim(),
      style: tripStyle.trim(),
      budget: budget.trim(),
      days,
    });

    if (!trimmedTitle) {
      setError('Title is required.');
      return;
    }
    if (!serialized.trim()) {
      setError('Itinerary details cannot be empty.');
      return;
    }

    setSaving(true);
    setError(null);

    const result = await onSave({
      title: trimmedTitle,
      tripStart: tripStart.trim() || null,
      tripEnd: tripEnd.trim() || null,
      text: serialized,
    });

    setSaving(false);

    if (result.ok) {
      onClose();
    } else {
      setError(result.message);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Pressable
            onPress={onClose}
            disabled={saving}
            style={({ pressed }) => [styles.headerButton, pressed ? styles.pressed : null]}
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Edit Itinerary</Text>
          <Pressable
            onPress={handleSave}
            disabled={saving}
            style={({ pressed }) => [
              styles.headerButton,
              styles.saveHeaderButton,
              saving ? styles.buttonDisabled : null,
              pressed && !saving ? styles.pressed : null,
            ]}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.saveHeaderText}>Save</Text>
            )}
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.field}>
            <Text style={styles.label}>Title</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="Itinerary title"
              placeholderTextColor="#9CA3AF"
              editable={!saving}
            />
          </View>

          <View style={styles.dateRow}>
            <View style={styles.dateField}>
              <Text style={styles.label}>Start Date</Text>
              <TextInput
                style={styles.input}
                value={tripStart}
                onChangeText={setTripStart}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#9CA3AF"
                editable={!saving}
                autoCapitalize="none"
              />
            </View>
            <View style={styles.dateField}>
              <Text style={styles.label}>End Date</Text>
              <TextInput
                style={styles.input}
                value={tripEnd}
                onChangeText={setTripEnd}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#9CA3AF"
                editable={!saving}
                autoCapitalize="none"
              />
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Trip basics</Text>
            <View style={styles.tripBasicsRow}>
              <View style={styles.tripBasicsField}>
                <Text style={styles.subLabel}>Base</Text>
                <TextInput
                  style={styles.input}
                  value={base}
                  onChangeText={setBase}
                  placeholder="e.g. Ermita"
                  placeholderTextColor="#9CA3AF"
                  editable={!saving}
                />
              </View>
              <View style={styles.tripBasicsField}>
                <Text style={styles.subLabel}>Style</Text>
                <TextInput
                  style={styles.input}
                  value={tripStyle}
                  onChangeText={setTripStyle}
                  placeholder="e.g. time-based"
                  placeholderTextColor="#9CA3AF"
                  editable={!saving}
                />
              </View>
              <View style={styles.tripBasicsField}>
                <Text style={styles.subLabel}>Budget</Text>
                <TextInput
                  style={styles.input}
                  value={budget}
                  onChangeText={setBudget}
                  placeholder="e.g. mid-range"
                  placeholderTextColor="#9CA3AF"
                  editable={!saving}
                />
              </View>
            </View>
          </View>

          <View style={styles.daysHeader}>
            <Text style={styles.label}>Days</Text>
            <Pressable
              onPress={() => {
                const nextNumber = days.length + 1;
                setDays((prev) => [
                  ...prev,
                  { id: makeDayId(), title: `Day ${nextNumber} — `, body: '' },
                ]);
              }}
              disabled={saving}
              style={({ pressed }) => [
                styles.addDayButton,
                pressed && !saving ? styles.pressed : null,
                saving ? styles.buttonDisabled : null,
              ]}
            >
              <Text style={styles.addDayButtonText}>+ Add day</Text>
            </Pressable>
          </View>

          {days.length === 0 ? (
            <View style={styles.emptyDaysBox}>
              <Text style={styles.emptyDaysText}>
                No days yet. Tap "+ Add day" to start building this itinerary.
              </Text>
            </View>
          ) : (
            days.map((day, index) => (
              <View key={day.id} style={styles.dayCard}>
                <View style={styles.dayCardHeader}>
                  <View style={styles.dayBar} />
                  <TextInput
                    style={styles.dayTitleInput}
                    value={day.title}
                    onChangeText={(value) => {
                      setDays((prev) =>
                        prev.map((d) => (d.id === day.id ? { ...d, title: value } : d)),
                      );
                    }}
                    placeholder={`Day ${index + 1} — `}
                    placeholderTextColor="#9CA3AF"
                    editable={!saving}
                  />
                  <Pressable
                    onPress={() => {
                      Alert.alert(
                        'Delete day?',
                        `Are you sure you want to delete ${day.title.trim() || `Day ${index + 1}`}?`,
                        [
                          {
                            text: 'Cancel',
                            style: 'cancel',
                          },
                          {
                            text: 'Delete',
                            style: 'destructive',
                            onPress: () => {
                              setDays((prev) => prev.filter((d) => d.id !== day.id));
                            },
                          },
                        ],
                      );
                    }}
                    disabled={saving}
                    style={({ pressed }) => [
                      styles.removeDayButton,
                      pressed && !saving ? styles.pressed : null,
                    ]}
                  >
                    <Text style={styles.removeDayButtonText}>Remove</Text>
                  </Pressable>
                </View>
                <TextInput
                  style={[styles.input, styles.dayBodyInput]}
                  value={day.body}
                  onChangeText={(value) => {
                    setDays((prev) =>
                      prev.map((d) => (d.id === day.id ? { ...d, body: value } : d)),
                    );
                  }}
                  placeholder={'09:00-11:00 - Place name - Description...'}
                  placeholderTextColor="#9CA3AF"
                  editable={!saving}
                  multiline
                  textAlignVertical="top"
                  scrollEnabled={false}
                />
              </View>
            ))
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F5F7F8',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) + 14 : 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  headerButton: {
    minWidth: 64,
    minHeight: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  saveHeaderButton: {
    backgroundColor: '#00D084',
  },
  headerTitle: {
    color: '#1A1A1A',
    fontSize: 17,
    fontWeight: '800',
  },
  cancelText: {
    color: '#6B7280',
    fontSize: 15,
    fontWeight: '700',
  },
  saveHeaderText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  content: {
    padding: 16,
    gap: 18,
    paddingBottom: 96,
  },
  errorBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  errorText: {
    color: '#DC2626',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
  },
  field: {
    gap: 6,
  },
  label: {
    color: '#374151',
    fontSize: 14,
    fontWeight: '800',
    marginLeft: 4,
  },
  input: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    color: '#1A1A1A',
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    lineHeight: 21,
  },
  dateRow: {
    flexDirection: 'row',
    gap: 12,
  },
  dateField: {
    flex: 1,
    gap: 6,
  },
  textArea: {
    minHeight: 180,
    textAlignVertical: 'top',
    lineHeight: 24,
  },
  subLabel: {
    color: '#6B7280',
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  tripBasicsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  tripBasicsField: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 100,
    gap: 4,
  },
  daysHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  addDayButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 208, 132, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(0, 208, 132, 0.32)',
  },
  addDayButtonText: {
    color: '#166534',
    fontSize: 13,
    fontWeight: '700',
  },
  emptyDaysBox: {
    borderWidth: 1,
    borderColor: '#D7DDE5',
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 18,
    alignItems: 'center',
  },
  emptyDaysText: {
    color: '#6B7280',
    fontSize: 13,
    textAlign: 'center',
  },
  dayCard: {
    borderWidth: 1,
    borderColor: '#D7DDE5',
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    padding: 12,
    gap: 10,
  },
  dayCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dayBar: {
    width: 3,
    alignSelf: 'stretch',
    backgroundColor: '#00D084',
    borderRadius: 2,
  },
  dayTitleInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#1A1A1A',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: '#F5F7F8',
  },
  removeDayButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.28)',
  },
  removeDayButtonText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '700',
  },
  dayBodyInput: {
    minHeight: 120,
    lineHeight: 22,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.82,
  },
});
