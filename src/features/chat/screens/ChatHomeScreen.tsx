import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppScreen from '../../../components/common/AppScreen';
import BrandLogo from '../../../components/common/BrandLogo';
import { theme } from '../../../config/theme';
import { useAuthStore } from '../../auth/store/auth.store';
import {
  deleteChat as deleteChatDoc,
  renameChat as renameChatDoc,
  subscribeChats,
} from '../../../services/firebase/chat.service';
import { useChatStore, type ChatSession } from '../../../store/chat.store';
import ChatThreadScreen from './ChatThreadScreen';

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

const SCREEN_WIDTH = Dimensions.get('window').width;
const SIDEBAR_WIDTH = Math.min(320, Math.round(SCREEN_WIDTH * 0.82));
const EDGE_SWIPE_WIDTH = 24;

export default function ChatHomeScreen() {
  const user = useAuthStore((state) => state.user);
  const selectedChatId = useChatStore((state) => state.selectedChatId);
  const chatsLoaded = useChatStore((state) => state.chatsLoaded);
  const chatOrder = useChatStore((state) => state.chatOrder);
  const chatsById = useChatStore((state) => state.chatsById);
  const startNewChat = useChatStore((state) => state.startNewChat);
  const openExistingChat = useChatStore((state) => state.openExistingChat);
  const setDraft = useChatStore((state) => state.setDraft);
  const hydrateChats = useChatStore((state) => state.hydrateChats);
  const showHome = useChatStore((state) => state.showHome);
  const [retryKey, setRetryKey] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<ChatSession | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameSubmitting, setRenameSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = React.useCallback(() => {
    setRefreshing(true);
    setRetryKey((value) => value + 1);
    // Bumps retryKey so the chat-list listener in useEffect re-attaches.
    setTimeout(() => setRefreshing(false), 800);
  }, []);
  const slideAnim = useRef(new Animated.Value(-SIDEBAR_WIDTH)).current;
  const sidebarOpenRef = useRef(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    sidebarOpenRef.current = sidebarOpen;
    Animated.timing(slideAnim, {
      toValue: sidebarOpen ? 0 : -SIDEBAR_WIDTH,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [sidebarOpen, slideAnim]);

  useEffect(() => {
    if (!user?.uid) return;

    return subscribeChats(user.uid, (rows) => {
      hydrateChats(rows);
    });
  }, [hydrateChats, retryKey, user?.uid]);

  const chatSessions = useMemo(() => {
    return chatOrder.map((id) => chatsById[id]).filter(Boolean);
  }, [chatOrder, chatsById]);

  const edgePanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        !sidebarOpenRef.current &&
        g.moveX < EDGE_SWIPE_WIDTH &&
        g.dx > 8 &&
        Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_, g) => {
        const next = Math.min(0, -SIDEBAR_WIDTH + g.dx);
        slideAnim.setValue(next);
      },
      onPanResponderRelease: (_, g) => {
        const shouldOpen = g.dx > SIDEBAR_WIDTH * 0.3 || g.vx > 0.4;
        setSidebarOpen(shouldOpen);
      },
      onPanResponderTerminate: () => setSidebarOpen(false),
    }),
  ).current;

  const sidebarPanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        sidebarOpenRef.current && g.dx < -8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_, g) => {
        const next = Math.max(-SIDEBAR_WIDTH, Math.min(0, g.dx));
        slideAnim.setValue(next);
      },
      onPanResponderRelease: (_, g) => {
        const shouldClose = g.dx < -SIDEBAR_WIDTH * 0.3 || g.vx < -0.4;
        setSidebarOpen(!shouldClose);
      },
    }),
  ).current;

  const closeSidebar = () => setSidebarOpen(false);
  const openSidebar = () => setSidebarOpen(true);

  const handleNewChat = () => {
    closeSidebar();
    setDraft('', null);
    startNewChat();
  };

  const handleOpenChat = (chatId: string) => {
    closeSidebar();
    openExistingChat(chatId);
  };

  const openRenameDialog = (chat: ChatSession) => {
    if (Platform.OS === 'ios' && typeof Alert.prompt === 'function') {
      Alert.prompt(
        'Rename chat',
        undefined,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Save',
            onPress: async (text?: string) => {
              const cleanTitle = String(text || '').trim();
              if (!cleanTitle) return;
              try {
                await renameChatDoc(chat.id, cleanTitle);
              } catch {
                Alert.alert('Rename failed', 'Could not rename this chat. Please try again.');
              }
            },
          },
        ],
        'plain-text',
        chat.title || '',
      );
      return;
    }

    setRenameValue(chat.title || '');
    setRenameTarget(chat);
  };

  const closeRenameDialog = () => {
    setRenameTarget(null);
    setRenameValue('');
    setRenameSubmitting(false);
  };

  const submitRename = async () => {
    if (!renameTarget) return;
    const cleanTitle = renameValue.trim();
    if (!cleanTitle) return;

    setRenameSubmitting(true);
    try {
      await renameChatDoc(renameTarget.id, cleanTitle);
      closeRenameDialog();
    } catch {
      setRenameSubmitting(false);
      Alert.alert('Rename failed', 'Could not rename this chat. Please try again.');
    }
  };

  const confirmDelete = (chat: ChatSession) => {
    Alert.alert(
      'Delete chat?',
      chat.title || 'This conversation will be permanently deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteChatDoc(chat.id);
              if (selectedChatId === chat.id) {
                showHome();
              }
            } catch {
              Alert.alert('Delete failed', 'Could not delete this chat. Please try again.');
            }
          },
        },
      ],
    );
  };

  const openChatActions = (chat: ChatSession) => {
    Alert.alert(
      chat.title || 'Chat',
      undefined,
      [
        { text: 'Rename', onPress: () => openRenameDialog(chat) },
        { text: 'Delete', style: 'destructive', onPress: () => confirmDelete(chat) },
        { text: 'Cancel', style: 'cancel' },
      ],
    );
  };

  const userInitial = String(user?.displayName || user?.email || 'U').trim().charAt(0).toUpperCase() || 'U';

  return (
    <AppScreen>
      <View style={styles.root}>
        <ChatThreadScreen onOpenSidebar={openSidebar} />

        {!sidebarOpen ? (
          <View
            {...edgePanResponder.panHandlers}
            style={styles.edgeCatcher}
            pointerEvents="box-only"
          />
        ) : null}

        {sidebarOpen ? (
          <Pressable style={styles.backdrop} onPress={closeSidebar} />
        ) : null}

        <Animated.View
          {...sidebarPanResponder.panHandlers}
          style={[
            styles.sidebar,
            {
              width: SIDEBAR_WIDTH,
              transform: [{ translateX: slideAnim }],
              paddingTop: insets.top + theme.spacing.md,
              paddingBottom: Math.max(insets.bottom, 6),
            },
          ]}
        >
          <View style={styles.sidebarHeader}>
            <BrandLogo size="lg" icon />
            <Pressable
              onPress={closeSidebar}
              style={({ pressed }) => [styles.sidebarCloseButton, pressed ? styles.pressed : null]}
              accessibilityLabel="Close sidebar"
            >
              <Text style={styles.sidebarCloseText}>✕</Text>
            </Pressable>
          </View>

          <Pressable
            onPress={handleNewChat}
            style={({ pressed }) => [styles.newChatButton, pressed ? styles.pressed : null]}
          >
            <Text style={styles.newChatButtonText}>＋  New chat</Text>
          </Pressable>

          <View style={styles.sidebarSectionRow}>
            <Text style={styles.sidebarSectionTitle}>Recent chats</Text>
            {user?.uid && !chatsLoaded ? (
              <Pressable
                onPress={() => setRetryKey((value) => value + 1)}
                style={({ pressed }) => [styles.sidebarRetry, pressed ? styles.pressed : null]}
              >
                <Text style={styles.sidebarRetryText}>Retry</Text>
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            style={styles.sidebarScroll}
            contentContainerStyle={styles.sidebarScrollContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
            }
          >
            {!chatsLoaded && user?.uid ? (
              <View style={styles.sidebarEmptyState}>
                <ActivityIndicator color={theme.colors.primary} />
                <Text style={styles.sidebarEmptyText}>Loading chats…</Text>
              </View>
            ) : chatSessions.length === 0 ? (
              <View style={styles.sidebarEmptyState}>
                <Text style={styles.sidebarEmptyText}>No chats yet</Text>
                <Text style={styles.sidebarEmptyHint}>
                  Start a new conversation and it will appear here.
                </Text>
              </View>
            ) : (
              chatSessions.map((chat) => {
                const active = chat.id === selectedChatId;
                return (
                  <View
                    key={chat.id}
                    style={[styles.sidebarChatRow, active ? styles.sidebarChatRowActive : null]}
                  >
                    <Pressable
                      onPress={() => handleOpenChat(chat.id)}
                      style={({ pressed }) => [
                        styles.sidebarChatRowBody,
                        pressed ? styles.pressed : null,
                      ]}
                    >
                      <Text
                        style={[styles.sidebarChatTitle, active ? styles.sidebarChatTitleActive : null]}
                        numberOfLines={1}
                      >
                        {chat.title || 'New chat'}
                      </Text>
                      <Text style={styles.sidebarChatMeta} numberOfLines={1}>
                        {formatRelativeDate(chat.updatedAt)}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => openChatActions(chat)}
                      hitSlop={8}
                      style={({ pressed }) => [
                        styles.sidebarChatMenuButton,
                        pressed ? styles.pressed : null,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`More actions for ${chat.title || 'this chat'}`}
                    >
                      <Text style={styles.sidebarChatMenuDots}>⋯</Text>
                    </Pressable>
                  </View>
                );
              })
            )}
          </ScrollView>

          {user ? (
            <View style={styles.sidebarFooter}>
              <View style={styles.sidebarAvatar}>
                <Text style={styles.sidebarAvatarText}>{userInitial}</Text>
              </View>
              <View style={styles.sidebarUserText}>
                <Text style={styles.sidebarUserName} numberOfLines={1}>
                  {user.displayName || 'Traveler'}
                </Text>
                <Text style={styles.sidebarUserEmail} numberOfLines={1}>
                  {user.email || ''}
                </Text>
              </View>
            </View>
          ) : null}
        </Animated.View>

        <Modal
          transparent
          animationType="fade"
          visible={Boolean(renameTarget)}
          onRequestClose={closeRenameDialog}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.renameBackdrop}
          >
            <Pressable style={styles.renameBackdropPress} onPress={closeRenameDialog} />
            <View style={styles.renameCard}>
              <Text style={styles.renameTitle}>Rename chat</Text>
              <TextInput
                value={renameValue}
                onChangeText={setRenameValue}
                placeholder="Chat title"
                placeholderTextColor={theme.colors.textSecondary}
                style={styles.renameInput}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={() => void submitRename()}
                maxLength={80}
                editable={!renameSubmitting}
              />
              <View style={styles.renameActions}>
                <Pressable
                  onPress={closeRenameDialog}
                  style={({ pressed }) => [styles.renameButton, pressed ? styles.pressed : null]}
                  disabled={renameSubmitting}
                >
                  <Text style={styles.renameButtonText}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={() => void submitRename()}
                  disabled={renameSubmitting || !renameValue.trim()}
                  style={({ pressed }) => [
                    styles.renameButton,
                    styles.renameButtonPrimary,
                    (renameSubmitting || !renameValue.trim()) ? styles.renameButtonDisabled : null,
                    pressed ? styles.pressed : null,
                  ]}
                >
                  {renameSubmitting ? (
                    <ActivityIndicator color={theme.colors.text} size="small" />
                  ) : (
                    <Text style={[styles.renameButtonText, styles.renameButtonTextPrimary]}>Save</Text>
                  )}
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  edgeCatcher: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: EDGE_SWIPE_WIDTH,
    backgroundColor: 'transparent',
    zIndex: 5,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    zIndex: 10,
  },
  sidebar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: theme.colors.surface,
    borderRightWidth: 1,
    borderRightColor: theme.colors.border,
    paddingHorizontal: theme.spacing.md,
    zIndex: 20,
    ...theme.shadow.card,
  },
  sidebarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.md,
  },
  sidebarCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceSoft,
  },
  sidebarCloseText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  newChatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    paddingHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.md,
  },
  newChatButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  sidebarSectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.sm,
  },
  sidebarSectionTitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  sidebarRetry: {
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 2,
    borderRadius: theme.radius.sm,
  },
  sidebarRetryText: {
    color: theme.colors.primary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  sidebarScroll: {
    flex: 1,
  },
  sidebarScrollContent: {
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  sidebarEmptyState: {
    paddingVertical: theme.spacing.lg,
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  sidebarEmptyText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  sidebarEmptyHint: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    textAlign: 'center',
    lineHeight: 18,
  },
  sidebarChatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: theme.radius.md,
    paddingRight: 4,
  },
  sidebarChatRowActive: {
    backgroundColor: theme.colors.primarySoft,
  },
  sidebarChatRowBody: {
    flex: 1,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
  },
  sidebarChatMenuButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sidebarChatMenuDots: {
    color: theme.colors.textSecondary,
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 22,
    marginTop: -4,
  },
  sidebarChatTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '600',
  },
  sidebarChatTitleActive: {
    fontWeight: '700',
  },
  sidebarChatMeta: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.xs,
    marginTop: 2,
  },
  sidebarFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingTop: theme.spacing.sm,
    paddingBottom: 2,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  renameBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  renameBackdropPress: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  renameCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
    ...theme.shadow.card,
  },
  renameTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.lg,
    fontWeight: '800',
  },
  renameInput: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 10,
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
  },
  renameActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: theme.spacing.sm,
  },
  renameButton: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 10,
    borderRadius: theme.radius.md,
    minWidth: 88,
    alignItems: 'center',
    justifyContent: 'center',
  },
  renameButtonPrimary: {
    backgroundColor: theme.colors.primary,
  },
  renameButtonDisabled: {
    opacity: 0.5,
  },
  renameButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  renameButtonTextPrimary: {
    color: theme.colors.text,
  },
  sidebarAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sidebarAvatarText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  sidebarUserText: {
    flex: 1,
  },
  sidebarUserName: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  sidebarUserEmail: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    marginTop: 2,
  },
  pressed: {
    opacity: 0.82,
  },
});