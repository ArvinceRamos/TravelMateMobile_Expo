import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AppScreen from '../../../components/common/AppScreen';
import { theme } from '../../../config/theme';
import { useAuthStore } from '../../auth/store/auth.store';
import { subscribeChats } from '../../../services/firebase/chat.service';
import { useChatStore } from '../../../store/chat.store';
import ChatThreadScreen from './ChatThreadScreen';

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

function formatRelativeDate(value: number) {
  if (!value) return 'No activity yet';

  const diffMinutes = Math.max(0, Math.round((Date.now() - value) / 60000));
  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes} min ago`;
  if (diffMinutes < 1440) return `${Math.round(diffMinutes / 60)} hr ago`;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(new Date(value));
}

export default function ChatHomeScreen() {
  const user = useAuthStore((state) => state.user);
  const currentView = useChatStore((state) => state.currentView);
  const selectedChatId = useChatStore((state) => state.selectedChatId);
  const hasHydrated = useChatStore((state) => state.hasHydrated);
  const chatsLoaded = useChatStore((state) => state.chatsLoaded);
  const chatOrder = useChatStore((state) => state.chatOrder);
  const chatsById = useChatStore((state) => state.chatsById);
  const startNewChat = useChatStore((state) => state.startNewChat);
  const openExistingChat = useChatStore((state) => state.openExistingChat);
  const setDraft = useChatStore((state) => state.setDraft);
  const hydrateChats = useChatStore((state) => state.hydrateChats);
  const showHome = useChatStore((state) => state.showHome);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!user?.uid) return;

    return subscribeChats(user.uid, (rows) => {
      hydrateChats(rows);
    });
  }, [hydrateChats, retryKey, user?.uid]);

  const chatSessions = useMemo(() => {
    return chatOrder.map((id) => chatsById[id]).filter(Boolean);
  }, [chatOrder, chatsById]);

  const hasSelectedChat = typeof selectedChatId === 'string' && selectedChatId.length > 0;

  const restoringExistingThread =
    hasHydrated &&
    currentView === 'thread' &&
    hasSelectedChat &&
    !chatsById[selectedChatId as string] &&
    !chatsLoaded;

  if (restoringExistingThread) {
    return (
      <AppScreen>
        <View style={styles.loadingState}>
          <ActivityIndicator color={theme.colors.primary} />
          <Text style={styles.loadingTitle}>Restoring your chat…</Text>
          <Text style={styles.loadingSubtitle}>We’re loading your saved conversation before showing the thread.</Text>
        </View>
      </AppScreen>
    );
  }

  if (currentView === 'thread') {
    return (
      <AppScreen>
        <ChatThreadScreen onBack={showHome} />
      </AppScreen>
    );
  }

  return (
    <AppScreen>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.heroCard}>
          <Text style={styles.eyebrow}>TravelMate AI</Text>
          <Text style={styles.title}>Travel chat</Text>
          <Text style={styles.subtitle}>
            Ask practical travel questions, build itineraries, and reopen past chats without losing your current state.
          </Text>
          <Pressable
            onPress={() => {
              setDraft('', null);
              startNewChat();
            }}
            style={({ pressed }) => [styles.primaryButton, pressed ? styles.pressed : null]}
          >
            <Text style={styles.primaryButtonText}>New chat</Text>
          </Pressable>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Starter prompts</Text>
          <Text style={styles.sectionSubtitle}>Quick ways to begin a useful travel conversation.</Text>
        </View>

        <View style={styles.cardGrid}>
          {STARTER_CARDS.map((item) => (
            <Pressable
              key={item.title}
              onPress={() => {
                setDraft(item.prompt, null);
                startNewChat();
              }}
              style={({ pressed }) => [styles.starterCard, pressed ? styles.pressed : null]}
            >
              <Text style={styles.starterEmoji}>{item.emoji}</Text>
              <Text style={styles.starterTitle}>{item.title}</Text>
              <Text style={styles.starterSubtitle}>{item.subtitle}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent chats</Text>
          <Text style={styles.sectionSubtitle}>Your latest saved conversations from Firestore.</Text>
          {user?.uid && !chatsLoaded ? (
            <Pressable
              onPress={() => setRetryKey((value) => value + 1)}
              style={({ pressed }) => [styles.linkButton, pressed ? styles.pressed : null]}
            >
              <Text style={styles.linkButtonText}>Retry loading chats</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.listCard}>
          {!chatsLoaded && user?.uid ? (
            <View style={styles.emptyListState}>
              <ActivityIndicator color={theme.colors.primary} />
              <Text style={styles.emptyListTitle}>Loading chats…</Text>
              <Text style={styles.emptyListSubtitle}>We’re restoring your latest conversations from Firestore.</Text>
            </View>
          ) : chatSessions.length === 0 ? (
            <View style={styles.emptyListState}>
              <Text style={styles.emptyListTitle}>No chats yet</Text>
              <Text style={styles.emptyListSubtitle}>Start a new conversation and it will appear here automatically.</Text>
              <Pressable
                onPress={() => {
                  setDraft('', null);
                  startNewChat();
                }}
                style={({ pressed }) => [styles.secondaryButton, pressed ? styles.pressed : null]}
              >
                <Text style={styles.secondaryButtonText}>Start chatting</Text>
              </Pressable>
            </View>
          ) : (
            chatSessions.map((chat, index) => (
              <Pressable
                key={chat.id}
                onPress={() => openExistingChat(chat.id)}
                style={({ pressed }) => [
                  styles.chatRow,
                  index < chatSessions.length - 1 ? styles.chatRowBorder : null,
                  pressed ? styles.pressed : null,
                ]}
              >
                <View style={styles.chatRowTextWrap}>
                  <Text style={styles.chatRowTitle} numberOfLines={1}>
                    {chat.title || 'New chat'}
                  </Text>
                  <Text style={styles.chatRowPreview} numberOfLines={2}>
                    {chat.lastMessagePreview || 'No messages yet'}
                  </Text>
                </View>
                <Text style={styles.chatRowMeta}>{formatRelativeDate(chat.updatedAt)}</Text>
              </Pressable>
            ))
          )}
        </View>
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: theme.spacing.lg,
    paddingBottom: theme.spacing.xxl,
    gap: theme.spacing.lg,
  },
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.xl,
    gap: theme.spacing.sm,
  },
  loadingTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.lg,
    fontWeight: '700',
    marginTop: theme.spacing.sm,
  },
  loadingSubtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
    lineHeight: 22,
    textAlign: 'center',
  },
  heroCard: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.xl,
    gap: theme.spacing.sm,
    ...theme.shadow.card,
  },
  eyebrow: {
    color: theme.colors.primary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
    marginBottom: theme.spacing.sm,
    textTransform: 'uppercase',
  },
  title: {
    color: theme.colors.text,
    fontSize: theme.fontSize.xl,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: theme.spacing.sm,
  },
  subtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
    lineHeight: 22,
    marginBottom: theme.spacing.lg,
    maxWidth: 620,
  },
  primaryButton: {
    alignSelf: 'flex-start',
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 14,
  },
  primaryButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  sectionHeader: {
    marginTop: theme.spacing.xl,
    marginBottom: theme.spacing.md,
  },
  sectionTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.lg,
    fontWeight: '700',
    marginBottom: theme.spacing.sm,
  },
  sectionSubtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  cardGrid: {
    gap: theme.spacing.md,
  },
  starterCard: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    padding: theme.spacing.md,
    minHeight: 112,
    justifyContent: 'flex-start',
  },
  starterEmoji: {
    fontSize: 28,
    marginBottom: theme.spacing.sm,
  },
  starterTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
    marginBottom: theme.spacing.sm,
  },
  starterSubtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  listCard: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    ...theme.shadow.card,
  },
  emptyListState: {
    padding: theme.spacing.lg,
  },
  emptyListTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
    marginBottom: theme.spacing.sm,
  },
  emptyListSubtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
    lineHeight: 22,
    textAlign: 'center',
  },
  secondaryButton: {
    alignSelf: 'center',
    minHeight: 40,
    marginTop: theme.spacing.md,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  linkButton: {
    alignSelf: 'flex-start',
    marginTop: theme.spacing.sm,
  },
  linkButtonText: {
    color: theme.colors.primary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
  },
  chatRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  chatRowTextWrap: {
    flex: 1,
  },
  chatRowTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
    marginBottom: theme.spacing.sm,
  },
  chatRowPreview: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  chatRowMeta: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    marginTop: 2,
  },
  pressed: {
    opacity: 0.82,
  },
});