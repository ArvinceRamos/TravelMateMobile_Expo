import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuthStore } from '../../auth/store/auth.store';
import { theme } from '../../../config/theme';
import { sendChat } from '../../../services/api/apiClient';
import {
  addMessage,
  createChat,
  setChatTitleOnce,
  subscribeMessages,
} from '../../../services/firebase/chat.service';
import { useChatStore } from '../../../store/chat.store';
import { useItineraryStore } from '../../../store/itinerary.store';
import { useMapStore } from '../../../store/map.store';
import { clampChatTitle, isMeaninglessTopic } from '../logic/chatTitles';
import { detectItineraryText } from '../../itineraries/logic/itineraryDetect';
import { useVoiceInput } from '../hooks/useVoiceInput';

const QUICK_SUGGESTIONS = [
  'Make a 3-day Manila itinerary with food and history, mid-range budget.',
  'Baguio day trip from Manila: route options, timing, and food stops.',
  'Solo traveler safety tips for Cebu City at night.',
  'Palawan 5 days: El Nido and Coron with a balanced itinerary.',
];

function formatTime(value: number) {
  if (!value) return '';
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function MessageBubble({
  role,
  content,
  createdAt,
  showSaveAction = false,
  saveLabel = 'Save itinerary',
  saving = false,
  onSave,
}: {
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  showSaveAction?: boolean;
  saveLabel?: string;
  saving?: boolean;
  onSave?: () => void;
}) {
  const isUser = role === 'user';

  return (
    <View style={[styles.messageRow, isUser ? styles.messageRowUser : styles.messageRowAssistant]}>
      <View style={[styles.messageBubble, isUser ? styles.userBubble : styles.assistantBubble]}>
        {!isUser ? <Text style={styles.assistantLabel}>TravelMate AI</Text> : null}
        <Text style={styles.messageText}>{content}</Text>
        <Text style={styles.messageTime}>{formatTime(createdAt)}</Text>
        {!isUser && showSaveAction && onSave ? (
          <Pressable
            onPress={onSave}
            disabled={saving || saveLabel === 'Saved'}
            style={({ pressed }) => [
              styles.saveButton,
              saveLabel === 'Saved' ? styles.saveButtonSaved : null,
              pressed && !saving && saveLabel !== 'Saved' ? styles.pressed : null,
            ]}
          >
            {saving ? <ActivityIndicator color={theme.colors.text} size="small" /> : <Text style={styles.saveButtonText}>{saveLabel}</Text>}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function ThinkingBubble() {
  return (
    <View style={styles.messageRow}>
      <View style={[styles.messageBubble, styles.assistantBubble, styles.thinkingBubble]}>
        <View style={styles.thinkingHeader}>
          <Text style={styles.assistantLabel}>TravelMate AI</Text>
          <Text style={styles.thinkingStatus}>Thinking</Text>
        </View>
        <Text style={styles.thinkingTitle}>Planning your answer…</Text>
        <View style={styles.thinkingLines}>
          <View style={[styles.thinkingLine, { width: '90%' }]} />
          <View style={[styles.thinkingLine, { width: '72%' }]} />
          <View style={[styles.thinkingLine, { width: '54%' }]} />
        </View>
      </View>
    </View>
  );
}

export default function ChatThreadScreen({ onBack }: { onBack: () => void }) {
  const user = useAuthStore((state) => state.user);
  const selectedChatId = useChatStore((state) => state.selectedChatId);
  const draft = useChatStore((state) => state.draft);
  const sending = useChatStore((state) => state.sending);
  const lastError = useChatStore((state) => state.lastError);
  const chatsById = useChatStore((state) => state.chatsById);
  const messagesByChatId = useChatStore((state) => state.messagesByChatId);
  const setDraft = useChatStore((state) => state.setDraft);
  const setSending = useChatStore((state) => state.setSending);
  const setLastError = useChatStore((state) => state.setLastError);
  const upsertChat = useChatStore((state) => state.upsertChat);
  const appendUserMessage = useChatStore((state) => state.appendUserMessage);
  const appendAssistantMessage = useChatStore((state) => state.appendAssistantMessage);
  const setMessagesForChat = useChatStore((state) => state.setMessagesForChat);
  const openExistingChat = useChatStore((state) => state.openExistingChat);

  const saveGeneratedItinerary = useItineraryStore((state) => state.saveGeneratedItinerary);
  const findSavedItineraryId = useItineraryStore((state) => state.findSavedItineraryId);
  const setMapPreviewFromReply = useMapStore((state) => state.setPreviewFromReply);

  const scrollRef = useRef<ScrollView | null>(null);
  const inputRef = useRef<TextInput | null>(null);
  const draftRef = useRef(draft);
  const [savingMessageId, setSavingMessageId] = useState<string | null>(null);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  const {
    supported: voiceSupported,
    status: voiceStatus,
    helperText: voiceHelperText,
    error: voiceError,
    listening: voiceListening,
    busy: voiceBusy,
    toggle: toggleVoiceInput,
  } = useVoiceInput({
    onFinalText: (text) => {
      const spokenText = String(text || '').trim();
      if (!spokenText) return;

      const existingDraft = String(draftRef.current || '').trim();
      setDraft(existingDraft ? `${existingDraft} ${spokenText}` : spokenText);
      inputRef.current?.focus();
    },
  });

  const activeChat = selectedChatId ? chatsById[selectedChatId] : null;
  const messages = selectedChatId ? messagesByChatId[selectedChatId] || [] : [];
  const title = activeChat?.title || 'New chat';
  const canSend = !!String(draft || '').trim() && !sending && !voiceListening && !voiceBusy;
  const canUseVoiceButton = !sending && (voiceSupported || voiceStatus === 'unsupported');
  const showVoiceStatusCard = Boolean(voiceHelperText) && (!sending || voiceListening || voiceBusy || voiceError);

  const itineraryMessageMeta = useMemo(() => {
    return messages.reduce<Record<string, { canSave: boolean; prompt: string; savedId: string | null }>>((acc, message, index) => {
      if (message.role !== 'assistant') return acc;

      const canSave = detectItineraryText(message.content);
      if (!canSave) {
        acc[message.id] = {
          canSave: false,
          prompt: '',
          savedId: null,
        };
        return acc;
      }

      let prompt = '';
      for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
        const previous = messages[cursor];
        if (previous?.role === 'user') {
          prompt = String(previous.content || '').trim();
          break;
        }
      }

      acc[message.id] = {
        canSave: true,
        prompt,
        savedId: findSavedItineraryId(selectedChatId, message.content),
      };

      return acc;
    }, {});
  }, [findSavedItineraryId, messages, selectedChatId]);

  useEffect(() => {
    if (!selectedChatId) return;

    return subscribeMessages(
      selectedChatId,
      (rows) => {
        setMessagesForChat(selectedChatId, rows);
      },
      () => {
        setLastError('You do not have access to this chat.');
      },
    );
  }, [selectedChatId, setLastError, setMessagesForChat]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 40);

    return () => clearTimeout(timeout);
  }, [messages.length, sending]);

  async function handleSaveItinerary(messageId: string, prompt: string, text: string) {
    if (!user?.uid || !selectedChatId || savingMessageId) return;

    setSavingMessageId(messageId);
    const result = await saveGeneratedItinerary({
      uid: user.uid,
      chatId: selectedChatId,
      prompt,
      text,
    });
    setSavingMessageId(null);

    if (!result.ok) {
      Alert.alert('Unable to save itinerary', result.message);
      return;
    }

    if (result.alreadySaved) {
      Alert.alert('Already saved', 'This itinerary is already in your saved itineraries.');
      return;
    }

    Alert.alert('Itinerary saved', 'You can now open it from the Saved Itineraries tab.');
  }

  async function handleSend(nextPrompt?: string) {
    const prompt = String(nextPrompt ?? draft ?? '').trim();
    if (!prompt || sending || voiceListening || voiceBusy || !user?.uid) return;

    setSending(true);
    setLastError(null);

    let chatId = selectedChatId;

    try {
      if (!chatId) {
        chatId = await createChat(user.uid);
        const now = Date.now();
        const provisionalTitle = clampChatTitle(prompt);

        upsertChat({
          id: chatId,
          title: provisionalTitle,
          createdAt: now,
          updatedAt: now,
          lastMessagePreview: prompt,
          titled: !isMeaninglessTopic(prompt),
        });
        openExistingChat(chatId);
      }

      appendUserMessage(chatId, prompt);
      await addMessage(chatId, 'user', prompt);

      if (!isMeaninglessTopic(prompt)) {
        await setChatTitleOnce(chatId, clampChatTitle(prompt));
      }

      const history = (useChatStore.getState().messagesByChatId[chatId] || []).map((message) => ({
        role: message.role,
        content: message.content,
      }));

      const result = await sendChat({
        messages: history,
        trip_state: {
          country: 'Philippines',
        },
      });

      appendAssistantMessage(chatId, result.reply);
      await addMessage(chatId, 'assistant', result.reply);
      setMapPreviewFromReply({
        chatId,
        replyText: result.reply,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Something went wrong. Please try again.';
      setLastError(message);
      if (chatId) {
        appendAssistantMessage(chatId, 'Something went wrong. Please try again.');
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable onPress={onBack} style={({ pressed }) => [styles.backButton, pressed ? styles.pressed : null]}>
          <Text style={styles.backButtonText}>‹ Chats</Text>
        </Pressable>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {selectedChatId ? 'Saved conversation' : 'New conversation'}
          </Text>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.messagesContent}
        style={styles.messagesScroll}
        keyboardShouldPersistTaps="handled"
      >
        {messages.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>Start a travel chat</Text>
            <Text style={styles.emptySubtitle}>
              Ask for itineraries, transport guidance, food areas, timing, and practical travel tips.
            </Text>
            <View style={styles.suggestionList}>
              {QUICK_SUGGESTIONS.map((item) => (
                <Pressable
                  key={item}
                  onPress={() => {
                    setDraft(item);
                    void handleSend(item);
                  }}
                  disabled={sending}
                  style={({ pressed }) => [styles.suggestionCard, pressed ? styles.pressed : null]}
                >
                  <Text style={styles.suggestionText}>{item}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {messages.map((message) => {
          const itineraryMeta = itineraryMessageMeta[message.id];
          const showSaveAction = message.role === 'assistant' && itineraryMeta?.canSave;
          const saveLabel = itineraryMeta?.savedId ? 'Saved' : 'Save itinerary';

          return (
            <MessageBubble
              key={message.id}
              role={message.role}
              content={message.content}
              createdAt={message.createdAt}
              showSaveAction={showSaveAction}
              saveLabel={saveLabel}
              saving={savingMessageId === message.id}
              onSave={() => {
                if (!showSaveAction || !itineraryMeta) return;
                void handleSaveItinerary(message.id, itineraryMeta.prompt, message.content);
              }}
            />
          );
        })}

        {sending ? <ThinkingBubble /> : null}
      </ScrollView>

      {lastError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{lastError}</Text>
        </View>
      ) : null}

      {showVoiceStatusCard ? (
        <View style={[styles.voiceStatusCard, voiceError ? styles.voiceStatusCardError : null]}>
          <Text style={styles.voiceStatusEyebrow}>
            {voiceListening ? 'Voice input active' : voiceStatus === 'unsupported' ? 'Voice input unavailable' : 'Voice input'}
          </Text>
          <Text style={styles.voiceStatusText}>{voiceHelperText}</Text>
        </View>
      ) : null}

      <View style={styles.composerWrap}>
        <TextInput
          ref={inputRef}
          multiline
          value={draft}
          onChangeText={setDraft}
          placeholder={voiceListening ? 'Listening… speak your travel question.' : 'Ask a travel question…'}
          placeholderTextColor={theme.colors.textSecondary}
          style={styles.input}
          textAlignVertical="top"
          editable={!sending}
        />
        <View style={styles.composerActions}>
          <Pressable
            onPress={() => {
              void toggleVoiceInput();
            }}
            disabled={!canUseVoiceButton}
            style={({ pressed }) => [
              styles.voiceButton,
              voiceListening ? styles.voiceButtonActive : null,
              !canUseVoiceButton ? styles.voiceButtonDisabled : null,
              pressed && canUseVoiceButton ? styles.pressed : null,
            ]}
            accessibilityRole="button"
            accessibilityLabel={voiceListening ? 'Stop voice input' : 'Start voice input'}
          >
            {voiceBusy ? (
              <ActivityIndicator color={theme.colors.text} size="small" />
            ) : (
              <Text style={styles.voiceButtonText}>{voiceListening ? '■' : '🎙️'}</Text>
            )}
          </Pressable>
          <Pressable
            onPress={() => {
              void handleSend();
            }}
            disabled={!canSend}
            style={({ pressed }) => [
              styles.sendButton,
              !canSend ? styles.sendButtonDisabled : null,
              pressed && canSend ? styles.pressed : null,
            ]}
          >
            {sending ? <ActivityIndicator color={theme.colors.text} /> : <Text style={styles.sendButtonText}>Send</Text>}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  backButton: {
    paddingVertical: theme.spacing.sm,
    paddingRight: theme.spacing.md,
    marginRight: theme.spacing.sm,
  },
  backButtonText: {
    color: theme.colors.primary,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.lg,
    fontWeight: '700',
  },
  headerSubtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    marginTop: 2,
  },
  messagesScroll: {
    flex: 1,
  },
  messagesContent: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  emptyState: {
    marginBottom: theme.spacing.md,
    padding: theme.spacing.lg,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  emptyTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.xl,
    fontWeight: '700',
    marginBottom: theme.spacing.xs,
  },
  emptySubtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
    lineHeight: 22,
    marginBottom: theme.spacing.md,
  },
  suggestionList: {
    gap: theme.spacing.sm,
  },
  suggestionCard: {
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    padding: theme.spacing.md,
  },
  suggestionText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    lineHeight: 21,
  },
  messageRow: {
    flexDirection: 'row',
    marginBottom: theme.spacing.sm,
  },
  messageRowUser: {
    justifyContent: 'flex-end',
  },
  messageRowAssistant: {
    justifyContent: 'flex-start',
  },
  messageBubble: {
    maxWidth: '88%',
    borderRadius: theme.radius.lg,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  userBubble: {
    backgroundColor: theme.colors.primary,
  },
  assistantBubble: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  assistantLabel: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
    marginBottom: theme.spacing.xs,
  },
  messageText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    lineHeight: 22,
  },
  messageTime: {
    color: theme.colors.textSecondary,
    fontSize: 11,
    marginTop: theme.spacing.xs,
    textAlign: 'right',
  },
  saveButton: {
    alignSelf: 'flex-start',
    minHeight: 36,
    marginTop: theme.spacing.sm,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonSaved: {
    backgroundColor: theme.colors.success,
  },
  saveButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  thinkingBubble: {
    minWidth: 240,
  },
  thinkingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.xs,
  },
  thinkingStatus: {
    color: theme.colors.primary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  thinkingTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
    marginBottom: theme.spacing.sm,
  },
  thinkingLines: {
    gap: theme.spacing.xs,
  },
  thinkingLine: {
    height: 10,
    borderRadius: 999,
    backgroundColor: theme.colors.border,
  },
  errorBox: {
    marginHorizontal: theme.spacing.lg,
    marginTop: theme.spacing.sm,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.danger,
    backgroundColor: 'rgba(255, 107, 107, 0.12)',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  errorText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  voiceStatusCard: {
    marginHorizontal: theme.spacing.lg,
    marginTop: theme.spacing.sm,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  voiceStatusCardError: {
    borderColor: theme.colors.warning,
    backgroundColor: 'rgba(246, 196, 83, 0.10)',
  },
  voiceStatusEyebrow: {
    color: theme.colors.primary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
    marginBottom: theme.spacing.xs,
    textTransform: 'uppercase',
  },
  voiceStatusText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  composerWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.lg,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  input: {
    flex: 1,
    minHeight: 52,
    maxHeight: 136,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    color: theme.colors.text,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 14,
    fontSize: theme.fontSize.md,
    lineHeight: 22,
  },
  composerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  voiceButton: {
    width: 52,
    height: 52,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceButtonActive: {
    backgroundColor: theme.colors.danger,
    borderColor: theme.colors.danger,
  },
  voiceButtonDisabled: {
    opacity: 0.55,
  },
  voiceButtonText: {
    color: theme.colors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  sendButton: {
    minWidth: 76,
    height: 52,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
  },
  sendButtonDisabled: {
    opacity: 0.45,
  },
  sendButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.82,
  },
});