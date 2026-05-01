import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '../../auth/store/auth.store';
import { theme } from '../../../config/theme';
import { sendChat } from '../../../services/api/apiClient';
import {
  MESSAGE_PAGE_SIZE,
  addMessage,
  createChat,
  fetchOlderMessages,
  setChatTitleOnce,
  subscribeMessages,
} from '../../../services/firebase/chat.service';
import { useChatStore } from '../../../store/chat.store';
import { useItineraryStore } from '../../../store/itinerary.store';
import { useMapStore } from '../../../store/map.store';
import { clampChatTitle, isMeaninglessTopic } from '../logic/chatTitles';
import { detectItineraryText } from '../../itineraries/logic/itineraryDetect';
import { useVoiceInput } from '../hooks/useVoiceInput';
import BrandLogo from '../../../components/common/BrandLogo';
import VoiceMode from './VoiceMode';
import {
  enqueueChatRetry,
  listQueuedChatRetries,
  markQueuedChatRetryAttempt,
  removeQueuedChatRetry,
} from '../services/offlineRetryQueue';

const STARTER_CARDS = [

  {
    emoji: '🍜',
    title: '3-day Manila itinerary',
    subtitle: 'Food + history, mid-range budget',
    prompt: 'Make a 3-day Manila itinerary with food and history, mid-range budget.',
  },
  {
    emoji: '🏔️',
    title: 'Baguio day trip',
    subtitle: 'Route options + timing + food stops',
    prompt: 'Baguio day trip from Manila: route options, timing, and food stops.',
  },
  {
    emoji: '🏝️',
    title: 'Weekend Cebu plan',
    subtitle: 'Beaches + city highlights + commute tips',
    prompt: 'Weekend Cebu plan: beaches, city highlights, and commute tips.',
  },
  {
    emoji: '🛡️',
    title: 'Solo safety guide',
    subtitle: 'Night transport + practical tips',
    prompt: 'Solo traveler safety tips for Cebu City at night.',
  },
];

function formatTime(value: number) {
  if (!value) return '';
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function shouldQueueChatRetry(message: string) {
  const normalized = String(message || '').toLowerCase();
  return !normalized.includes('session expired') &&
    !normalized.includes('access was denied') &&
    !normalized.includes('do not have access');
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
            {saving ? (
              <ActivityIndicator color={theme.colors.text} size="small" />
            ) : (
              <Text style={styles.saveButtonText}>{saveLabel}</Text>
            )}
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

export default function ChatThreadScreen({ onOpenSidebar }: { onOpenSidebar?: () => void }) {
  const user = useAuthStore((state) => state.user);
  const selectedChatId = useChatStore((state) => state.selectedChatId);
  const draft = useChatStore((state) => state.getDraft(state.selectedChatId));
  const sendingChatId = useChatStore((state) => state.sendingChatId);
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
  const sendInFlightRef = useRef(false);
  const insets = useSafeAreaInsets();
  const [savingMessageId, setSavingMessageId] = useState<string | null>(null);
  const [lastSubmittedPrompt, setLastSubmittedPrompt] = useState('');
  const [voiceModeOpen, setVoiceModeOpen] = useState(false);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [hasOlderMessages, setHasOlderMessages] = useState(true);
  const [offlineQueueCount, setOfflineQueueCount] = useState(0);
  const suppressNextAutoScrollRef = useRef(false);
  const voiceBaseRef = useRef('');
  const prevVoiceListeningRef = useRef(false);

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
      const base = voiceBaseRef.current || '';
      if (!spokenText) {
        voiceBaseRef.current = '';
        return;
      }
      const nextDraft = base ? `${base} ${spokenText}` : spokenText;
      setDraft(nextDraft, selectedChatId);
      voiceBaseRef.current = '';
      inputRef.current?.focus();
    },
    onInterimText: (text) => {
      const interim = String(text || '').trim();
      const base = voiceBaseRef.current || '';
      if (!interim) {
        setDraft(base, selectedChatId);
        return;
      }
      setDraft(base ? `${base} ${interim}` : interim, selectedChatId);
    },
  });

  useEffect(() => {
    if (!prevVoiceListeningRef.current && voiceListening) {
      voiceBaseRef.current = String(draftRef.current || '').trim();
    }
    prevVoiceListeningRef.current = voiceListening;
  }, [voiceListening]);

  const activeChat = selectedChatId ? chatsById[selectedChatId] : null;
  const messages = selectedChatId ? messagesByChatId[selectedChatId] || [] : [];
  const title = activeChat?.title || 'New chat';
  const sending = sendingChatId !== null && sendingChatId === selectedChatId;
  const canSend = !!String(draft || '').trim() && !sending && !voiceListening && !voiceBusy;
  const canUseVoiceButton = !sending && (voiceSupported || voiceStatus === 'unsupported');
  const showVoiceStatusCard = voiceListening || voiceBusy || Boolean(voiceError);

  async function refreshOfflineQueueCount() {
    if (!user?.uid) {
      setOfflineQueueCount(0);
      return;
    }

    const queued = await listQueuedChatRetries(user.uid);
    setOfflineQueueCount(queued.length);
  }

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
    if (!selectedChatId) return undefined;

    let active = true;
    const chatId = selectedChatId;
    const unsubscribe = subscribeMessages(
      chatId,
      (rows) => {
        if (!active || useChatStore.getState().selectedChatId !== chatId) return;

        const firstLiveMessage = rows[0];
        const liveIds = new Set(rows.map((message) => message.id));
        const existingMessages = useChatStore.getState().messagesByChatId[chatId] || [];
        const olderMessages = firstLiveMessage
          ? existingMessages.filter(
              (message) => message.createdAt < firstLiveMessage.createdAt && !liveIds.has(message.id),
            )
          : [];

        setMessagesForChat(chatId, [...olderMessages, ...rows]);
        setHasOlderMessages(rows.length === MESSAGE_PAGE_SIZE);
      },
      () => {
        if (!active || useChatStore.getState().selectedChatId !== chatId) return;
        setLastError('You do not have access to this chat.');
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [selectedChatId, setLastError, setMessagesForChat]);

  useEffect(() => {
    setHasOlderMessages(true);
  }, [selectedChatId]);

  useEffect(() => {
    void refreshOfflineQueueCount();

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void flushOfflineRetryQueue();
      }
    });

    return () => subscription.remove();
  }, [user?.uid]);

  useEffect(() => {
    if (suppressNextAutoScrollRef.current) {
      suppressNextAutoScrollRef.current = false;
      return undefined;
    }

    const timeout = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 40);

    return () => clearTimeout(timeout);
  }, [messages.length, sending]);

  async function handleLoadOlderMessages() {
    if (!selectedChatId || loadingOlderMessages || !hasOlderMessages || messages.length === 0) return;

    const oldestMessage = messages[0];
    setLoadingOlderMessages(true);

    try {
      const olderMessages = await fetchOlderMessages(selectedChatId, oldestMessage.createdAt);
      if (olderMessages.length === 0) {
        setHasOlderMessages(false);
        return;
      }

      const currentMessages = useChatStore.getState().messagesByChatId[selectedChatId] || [];
      const currentIds = new Set(currentMessages.map((message) => message.id));
      const mergedMessages = [
        ...olderMessages.filter((message) => !currentIds.has(message.id)),
        ...currentMessages,
      ];

      suppressNextAutoScrollRef.current = true;
      setMessagesForChat(selectedChatId, mergedMessages);
      setHasOlderMessages(olderMessages.length === MESSAGE_PAGE_SIZE);
    } catch {
      setLastError('Could not load older messages. Please try again.');
    } finally {
      setLoadingOlderMessages(false);
    }
  }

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

  async function flushOfflineRetryQueue() {
    if (!user?.uid || sending || sendInFlightRef.current) return;

    const queued = await listQueuedChatRetries(user.uid);
    setOfflineQueueCount(queued.length);
    if (queued.length === 0) return;

    for (const item of queued) {
      try {
        await handleSend(item.prompt, {
          chatId: item.chatId,
          skipOfflineQueue: true,
        });
        await removeQueuedChatRetry(item.id);
        await refreshOfflineQueueCount();
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Still offline. We will keep this message queued.';
        await markQueuedChatRetryAttempt(item.id, message);
        await refreshOfflineQueueCount();
        setLastError('Still offline. Your queued message is saved and ready to retry.');
        return;
      }
    }

    setLastError(null);
    await refreshOfflineQueueCount();
  }

  async function handleSend(
    nextPrompt?: string,
    options: { chatId?: string | null; skipOfflineQueue?: boolean } = {},
  ) {
    const prompt = String(nextPrompt ?? draft ?? '').trim();
    if (!prompt || sending || sendInFlightRef.current || !user?.uid) return;

    sendInFlightRef.current = true;
    setLastError(null);
    setLastSubmittedPrompt(prompt);

    let chatId = options.chatId ?? selectedChatId;

    if (chatId) {
      setSending(chatId);
    }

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
        setSending(chatId);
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

      let locationContext: Record<string, unknown> = {};
      try {
        const Location = await import('expo-location');
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status === 'granted') {
          const pos = await Location.getLastKnownPositionAsync();
          if (pos) {
            locationContext = {
              location: {
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
                accuracyMeters: pos.coords.accuracy ?? null,
                capturedAt: pos.timestamp,
                source: 'device',
                permissionState: 'granted',
                trustedExact: false,
              },
            };
          }
        }
      } catch {}

      const result = await sendChat({
        messages: history,
        trip_state: {
          country: 'Philippines',
          ...locationContext,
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

      if (options.skipOfflineQueue) {
        setLastError(message);
        throw error;
      }

      if (user?.uid && shouldQueueChatRetry(message)) {
        await enqueueChatRetry({
          uid: user.uid,
          chatId: chatId || null,
          prompt,
          reason: message,
        });
        await refreshOfflineQueueCount();
        setLastError(`${message} Saved this message to retry from the queue.`);
      } else {
        setLastError(message);
      }
    } finally {
      sendInFlightRef.current = false;
      setSending(null);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'android' ? 84 : 0}
    >
      <View style={styles.header}>
        <Pressable
          onPress={() => onOpenSidebar?.()}
          style={({ pressed }) => [styles.menuButton, pressed ? styles.pressed : null]}
          accessibilityRole="button"
          accessibilityLabel="Open chats menu"
        >
          <View style={styles.menuIcon}>
            <View style={styles.menuIconBar} />
            <View style={styles.menuIconBar} />
            <View style={styles.menuIconBar} />
          </View>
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
        {messages.length > 0 && hasOlderMessages ? (
          <Pressable
            onPress={() => {
              void handleLoadOlderMessages();
            }}
            disabled={loadingOlderMessages}
            style={({ pressed }) => [
              styles.loadOlderButton,
              pressed && !loadingOlderMessages ? styles.pressed : null,
              loadingOlderMessages ? styles.loadOlderButtonDisabled : null,
            ]}
          >
            {loadingOlderMessages ? (
              <ActivityIndicator color={theme.colors.textSecondary} size="small" />
            ) : (
              <Text style={styles.loadOlderText}>Load older messages</Text>
            )}
          </Pressable>
        ) : null}

        {messages.length === 0 ? (
          <View style={styles.emptyState}>
            <BrandLogo size="xl" style={styles.heroBrand} />
            <Text style={styles.heroTitle}>Where are you traveling?</Text>
            <Text style={styles.heroSubtitle}>Your AI-driven travel planning assistant</Text>
            <Text style={styles.emptySectionLabel}>Starter prompts</Text>
            <View style={styles.suggestionList}>
              {STARTER_CARDS.map((item) => (
                <Pressable
                  key={item.title}
                  onPress={() => {
                    setDraft(item.prompt, selectedChatId);
                    void handleSend(item.prompt);
                  }}
                  disabled={sending}
                  style={({ pressed }) => [styles.starterCard, pressed ? styles.pressed : null]}
                >
                  <Text style={styles.starterEmoji}>{item.emoji}</Text>
                  <Text style={styles.starterTitle}>{item.title}</Text>
                  <Text style={styles.starterSubtitle}>{item.subtitle}</Text>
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
          <View style={styles.errorActions}>
            {lastSubmittedPrompt || offlineQueueCount > 0 ? (
              <Pressable
                onPress={() => {
                  if (offlineQueueCount > 0) {
                    void flushOfflineRetryQueue();
                    return;
                  }

                  void handleSend(lastSubmittedPrompt);
                }}
                disabled={sending}
                style={({ pressed }) => [
                  styles.errorButton,
                  pressed && !sending ? styles.pressed : null,
                  sending ? styles.errorButtonDisabled : null,
                ]}
              >
                <Text style={styles.errorButtonText}>
                  {sending
                    ? 'Retrying…'
                    : offlineQueueCount > 0
                      ? `Retry queued (${offlineQueueCount})`
                      : 'Try again'}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => setLastError(null)}
              style={({ pressed }) => [styles.errorButton, styles.errorButtonGhost, pressed ? styles.pressed : null]}
            >
              <Text style={styles.errorButtonText}>Dismiss</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {showVoiceStatusCard ? (
        <View style={[styles.voiceStatusCard, voiceError ? styles.voiceStatusCardError : null]}>
          <Text style={styles.voiceStatusEyebrow}>
            {voiceListening ? 'Voice input active' : voiceStatus === 'unsupported' ? 'Voice input unavailable' : 'Voice input'}
          </Text>
          <Text style={styles.voiceStatusText} numberOfLines={2}>
            {voiceHelperText}
          </Text>
        </View>
      ) : null}

      <View
        style={[
          styles.composerWrap,
          {
            paddingBottom: theme.spacing.sm,
          },
        ]}
      >
        <View style={styles.inputPill}>
          <TextInput
            ref={inputRef}
            multiline
            value={draft}
            onChangeText={(value) => setDraft(value, selectedChatId)}
            placeholder={voiceListening ? 'Listening… speak your travel question.' : 'Ask a travel question…'}
            placeholderTextColor={theme.colors.textSecondary}
            style={styles.input}
            textAlignVertical="center"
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
          {String(draft || '').trim().length === 0 && voiceSupported ? (
            <Pressable
              onPress={() => setVoiceModeOpen(true)}
              disabled={sending || voiceListening || voiceBusy}
              style={({ pressed }) => [
                styles.waveModeButton,
                (sending || voiceListening || voiceBusy) ? styles.sendButtonDisabled : null,
                pressed && !(sending || voiceListening || voiceBusy) ? styles.pressed : null,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Start voice mode"
            >
              <View style={styles.waveModeIcon}>
                <View style={[styles.waveModeBar, styles.waveModeBarSm]} />
                <View style={[styles.waveModeBar, styles.waveModeBarMd]} />
                <View style={[styles.waveModeBar, styles.waveModeBarLg]} />
                <View style={[styles.waveModeBar, styles.waveModeBarMd]} />
                <View style={[styles.waveModeBar, styles.waveModeBarSm]} />
              </View>
            </Pressable>
          ) : (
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
          )}
          </View>
        </View>
      </View>

      {voiceModeOpen ? (
        <VoiceMode
          visible={voiceModeOpen}
          onClose={() => setVoiceModeOpen(false)}
          onSendVoice={handleSend}
          messages={messages}
          sending={sending}
        />
      ) : null}
    </KeyboardAvoidingView>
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
    paddingBottom: theme.spacing.md,
    backgroundColor: theme.colors.background,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  menuButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: theme.spacing.sm,
    borderRadius: theme.radius.md,
  },
  menuIcon: {
    width: 22,
    height: 16,
    justifyContent: 'space-between',
  },
  menuIconBar: {
    height: 2.5,
    borderRadius: 2,
    backgroundColor: theme.colors.text,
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
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.md,
    width: '100%',
    maxWidth: theme.layout.contentMaxWidth,
    alignSelf: 'center',
  },
  loadOlderButton: {
    alignSelf: 'center',
    minHeight: 36,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadOlderButtonDisabled: {
    opacity: 0.7,
  },
  loadOlderText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  emptyState: {
    marginBottom: theme.spacing.md,
    padding: theme.spacing.lg,
    borderRadius: theme.radius.xl,
    ...theme.shadow.soft,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  heroBrand: {
    alignSelf: 'center',
    textAlign: 'center',
    marginBottom: theme.spacing.sm,
  },
  heroTitle: {
    color: theme.colors.text,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
    marginBottom: theme.spacing.xs,
  },
  heroSubtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: theme.spacing.md,
  },
  emptySectionLabel: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
    marginBottom: theme.spacing.sm,
  },
  suggestionList: {
    gap: theme.spacing.sm,
  },
  starterCard: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    padding: theme.spacing.md,
  },
  starterEmoji: {
    fontSize: 24,
    marginBottom: theme.spacing.xs,
  },
  starterTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
    marginBottom: 2,
  },
  starterSubtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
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
    borderRadius: theme.radius.xl,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  userBubble: {
    backgroundColor: theme.colors.primary,
    ...theme.shadow.soft,
  },
  assistantBubble: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadow.soft,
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
    flexShrink: 1,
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
  errorActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.sm,
  },
  errorButton: {
    minHeight: 36,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorButtonGhost: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  errorButtonDisabled: {
    opacity: 0.7,
  },
  errorButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
voiceStatusCard: {
  marginHorizontal: theme.spacing.lg,
  marginTop: 4,
  marginBottom: 4,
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
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  voiceStatusText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    lineHeight: 18,
  },
  composerWrap: {
    flexShrink: 0,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  inputPill: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    paddingLeft: theme.spacing.md,
    paddingRight: 6,
    paddingVertical: 6,
  },
  input: {
    flex: 1,
    minHeight: 36,
    maxHeight: 132,
    color: theme.colors.text,
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 0,
    fontSize: theme.fontSize.md,
    lineHeight: 22,
    backgroundColor: 'transparent',
    includeFontPadding: false,
  },
  composerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  voiceButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  voiceButtonActive: {
    backgroundColor: theme.colors.danger,
    borderColor: theme.colors.danger,
  },
  voiceButtonDisabled: {
    opacity: 0.55,
  },
  voiceButtonText: {
    color: theme.colors.textSecondary,
    fontSize: 18,
    fontWeight: '600',
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.45,
  },
  sendButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  waveModeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveModeIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 18,
  },
  waveModeBar: {
    width: 3,
    backgroundColor: '#ffffff',
    borderRadius: 2,
  },
  waveModeBarSm: {
    height: 5,
  },
  waveModeBarMd: {
    height: 10,
  },
  waveModeBarLg: {
    height: 16,
  },
  pressed: {
    opacity: 0.82,
  },
});