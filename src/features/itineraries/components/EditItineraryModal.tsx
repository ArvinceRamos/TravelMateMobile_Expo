import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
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

export default function EditItineraryModal({ visible, itinerary, onSave, onClose }: Props) {
  const [title, setTitle] = useState('');
  const [tripStart, setTripStart] = useState('');
  const [tripEnd, setTripEnd] = useState('');
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible && itinerary) {
      setTitle(itinerary.title || '');
      setTripStart(itinerary.tripStart || '');
      setTripEnd(itinerary.tripEnd || '');
      setText(itinerary.text || '');
      setError(null);
      setSaving(false);
    }
  }, [visible, itinerary]);

  async function handleSave() {
    const trimmedTitle = title.trim();
    const trimmedText = text.trim();

    if (!trimmedTitle) {
      setError('Title is required.');
      return;
    }
    if (!trimmedText) {
      setError('Itinerary details cannot be empty.');
      return;
    }

    setSaving(true);
    setError(null);

    const result = await onSave({
      title: trimmedTitle,
      tripStart: tripStart.trim() || null,
      tripEnd: tripEnd.trim() || null,
      text: trimmedText,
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
            <Text style={styles.label}>Itinerary Details</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={text}
              onChangeText={setText}
              placeholder="Itinerary details..."
              placeholderTextColor="#9CA3AF"
              editable={!saving}
              multiline
              textAlignVertical="top"
            />
          </View>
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
    paddingVertical: 14,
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
    paddingBottom: 40,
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
    minHeight: 280,
    textAlignVertical: 'top',
    lineHeight: 24,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.82,
  },
});