import React, { useEffect, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
  const chatOrder = useChatStore((state) => state.chatOrder);
  const chatsById = useChatStore((state) => state.chatsById);
  const startNewChat = useChatStore((state) => state.startNewChat);
  const openExistingChat = useChatStore((state) => state.openExistingChat);
  const setDraft = useChatStore((state) => state.setDraft);
  const hydrateChats = useChatStore((state) => state.hydrateChats);
  const showHome = useChatStore((state) => state.showHome);

  useEffect(() => {
    if (!user?.uid) return;

    return subscribeChats(user.uid, (rows) => {
      hydrateChats(rows);
    });
  }, [hydrateChats, user?.uid]);

  const chatSessions = useMemo(() => {
    return chatOrder.map((id) => chatsById[id]).filter(Boolean);
  }, [chatOrder, chatsById]);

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
              setDraft('');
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
                setDraft(item.prompt);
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
        </View>

        <View style={styles.listCard}>
          {chatSessions.length === 0 ? (
            <View style={styles.emptyListState}>
              <Text style={styles.emptyListTitle}>No chats yet</Text>
              <Text style={styles.emptyListSubtitle}>Start a new conversation and it will appear here automatically.</Text>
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
    paddingBottom: theme.spacing.xl,
  },
  heroCard: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
  },
  eyebrow: {
    color: theme.colors.primary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
    marginBottom: theme.spacing.xs,
    textTransform: 'uppercase',
  },
  title: {
    color: theme.colors.text,
    fontSize: theme.fontSize.xxl,
    fontWeight: '700',
    marginBottom: theme.spacing.sm,
  },
  subtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
    lineHeight: 22,
    marginBottom: theme.spacing.lg,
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
    marginBottom: theme.spacing.xs,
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
    padding: theme.spacing.lg,
  },
  starterEmoji: {
    fontSize: 28,
    marginBottom: theme.spacing.sm,
  },
  starterTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
    marginBottom: theme.spacing.xs,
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
    overflow: 'hidden',
  },
  emptyListState: {
    padding: theme.spacing.lg,
  },
  emptyListTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
    marginBottom: theme.spacing.xs,
  },
  emptyListSubtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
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
    marginBottom: theme.spacing.xs,
  },
  chatRowPreview: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  chatRowMeta: {
    color: theme.colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  pressed: {
    opacity: 0.82,
  },
});