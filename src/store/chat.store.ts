import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deriveChatTitle } from '../features/chat/logic/chatTitles';
import type { NormalizedMessage } from '../features/chat/logic/messageNormalization';
import { appStorage } from './storage';

export type ChatSession = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  lastMessagePreview: string;
  titled?: boolean;
};

export type ChatMessage = NormalizedMessage & {
  id: string;
  createdAt: number;
  pending?: boolean;
};

type ChatView = 'home' | 'thread';

type PersistedChatState = {
  ownerUid: string | null;
  currentView: ChatView;
  selectedChatId: string | null;
  draftsByChatKey: Record<string, string>;
};

type ChatState = {
  hasHydrated: boolean;
  ownerUid: string | null;
  currentView: ChatView;
  selectedChatId: string | null;
  chatsLoaded: boolean;
  draftsByChatKey: Record<string, string>;
  sendingChatId: string | null;
  lastError: string | null;
  chatsById: Record<string, ChatSession>;
  chatOrder: string[];
  messagesByChatId: Record<string, ChatMessage[]>;
  setHasHydrated: (value: boolean) => void;
  setDraft: (value: string, chatId?: string | null) => void;
  setSending: (chatId: string | null) => void;
  setLastError: (value: string | null) => void;
  showHome: () => void;
  startNewChat: () => void;
  openExistingChat: (chatId: string) => void;
  hydrateChats: (sessions: ChatSession[]) => void;
  upsertChat: (session: ChatSession) => void;
  appendUserMessage: (chatId: string, content: string) => void;
  appendAssistantMessage: (chatId: string, content: string, pending?: boolean) => void;
  setMessagesForChat: (chatId: string, messages: ChatMessage[]) => void;
  getMessagesForChat: (chatId: string | null | undefined) => ChatMessage[];
  getDraft: (chatId?: string | null) => string;
  clearDraft: (chatId?: string | null) => void;
  clearChatMessages: (chatId: string) => void;
  resetForAuthUser: (uid: string | null) => void;
};

const NEW_CHAT_DRAFT_KEY = '__new_chat__';

function getDraftKey(chatId?: string | null) {
  const normalized = String(chatId || '').trim();
  return normalized || NEW_CHAT_DRAFT_KEY;
}

function pruneDrafts(draftsByChatKey: Record<string, string>) {
  return Object.entries(draftsByChatKey || {}).reduce<Record<string, string>>((acc, [key, value]) => {
    const normalizedValue = String(value || '');
    if (normalizedValue) {
      acc[key] = normalizedValue;
    }
    return acc;
  }, {});
}

function buildPersistedChatState(state: ChatState): PersistedChatState {
  return {
    ownerUid: state.ownerUid,
    currentView: state.currentView,
    selectedChatId: state.selectedChatId,
    draftsByChatKey: pruneDrafts(state.draftsByChatKey),
  };
}

function createMessage(role: 'user' | 'assistant', content: string, pending = false): ChatMessage {
  return {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    role,
    content,
    createdAt: Date.now(),
    pending,
  };
}

function upsertSession(
  sessions: Record<string, ChatSession>,
  order: string[],
  session: ChatSession,
): { chatsById: Record<string, ChatSession>; chatOrder: string[] } {
  return {
    chatsById: {
      ...sessions,
      [session.id]: session,
    },
    chatOrder: order.includes(session.id) ? order : [session.id, ...order],
  };
}

export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => ({
      hasHydrated: false,
      ownerUid: null,
      currentView: 'home',
      selectedChatId: null,
      chatsLoaded: false,
      draftsByChatKey: {},
      sendingChatId: null,
      lastError: null,
      chatsById: {},
      chatOrder: [],
      messagesByChatId: {},
      setHasHydrated: (value) => set({ hasHydrated: value }),
      setDraft: (value, chatId) =>
        set((state) => {
          const key = getDraftKey(chatId ?? state.selectedChatId);
          const nextDrafts = { ...state.draftsByChatKey };
          const normalizedValue = String(value || '');

          if (normalizedValue) {
            nextDrafts[key] = normalizedValue;
          } else {
            delete nextDrafts[key];
          }

          return {
            draftsByChatKey: nextDrafts,
          };
        }),
      setSending: (chatId) => set({ sendingChatId: chatId }),
      setLastError: (value) => set({ lastError: value }),
      showHome: () => set({ currentView: 'home', lastError: null }),
      startNewChat: () =>
        set({
          currentView: 'thread',
          selectedChatId: null,
          lastError: null,
        }),
      openExistingChat: (chatId) =>
        set({
          currentView: 'thread',
          selectedChatId: chatId,
          lastError: null,
        }),
      hydrateChats: (sessions) =>
        set((state) => {
          const incoming = Array.isArray(sessions) ? sessions : [];
          const nextById = { ...state.chatsById };

          for (const session of incoming) {
            nextById[session.id] = {
              ...nextById[session.id],
              ...session,
            };
          }

          const orderedIds = incoming
            .slice()
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .map((session) => session.id);

          const nextOrder = [...orderedIds];
          for (const existingId of state.chatOrder) {
            if (!nextOrder.includes(existingId) && nextById[existingId]) {
              nextOrder.push(existingId);
            }
          }

          const selectedChatStillExists = state.selectedChatId ? Boolean(nextById[state.selectedChatId]) : false;
          const shouldDropInvalidSelection = state.currentView === 'thread' && state.selectedChatId && !selectedChatStillExists;

          return {
            chatsLoaded: true,
            chatsById: nextById,
            chatOrder: nextOrder,
            currentView: shouldDropInvalidSelection ? 'home' : state.currentView,
            selectedChatId: shouldDropInvalidSelection ? null : state.selectedChatId,
          };
        }),
      upsertChat: (session) =>
        set((state) => ({
          ...upsertSession(state.chatsById, state.chatOrder, session),
        })),
      appendUserMessage: (chatId, content) => {
        const text = String(content || '').trim();
        if (!chatId || !text) return;

        const state = get();
        const existingMessages = state.messagesByChatId[chatId] || [];
        const nextMessages = [...existingMessages, createMessage('user', text)];
        const previousSession = state.chatsById[chatId];
        const now = Date.now();
        const session: ChatSession = {
          id: chatId,
          title: deriveChatTitle(nextMessages, text),
          createdAt: previousSession?.createdAt || now,
          updatedAt: now,
          lastMessagePreview: text,
          titled: previousSession?.titled ?? false,
        };

        set((current) => {
          const nextDrafts = { ...current.draftsByChatKey };
          delete nextDrafts[getDraftKey(chatId)];
          delete nextDrafts[NEW_CHAT_DRAFT_KEY];

          return {
            currentView: 'thread',
            selectedChatId: chatId,
            lastError: null,
            draftsByChatKey: nextDrafts,
            messagesByChatId: {
              ...current.messagesByChatId,
              [chatId]: nextMessages,
            },
            ...upsertSession(current.chatsById, current.chatOrder, session),
          };
        });
      },
      appendAssistantMessage: (chatId, content, pending = false) => {
        const text = String(content || '').trim();
        if (!chatId || !text) return;

        const state = get();
        const existingMessages = state.messagesByChatId[chatId] || [];
        const nextMessages = [...existingMessages, createMessage('assistant', text, pending)];
        const previousSession = state.chatsById[chatId];
        const now = Date.now();
        const session: ChatSession = {
          id: chatId,
          title: previousSession?.title || 'New chat',
          createdAt: previousSession?.createdAt || now,
          updatedAt: now,
          lastMessagePreview: text,
          titled: previousSession?.titled ?? false,
        };

        set((current) => ({
          messagesByChatId: {
            ...current.messagesByChatId,
            [chatId]: nextMessages,
          },
          ...upsertSession(current.chatsById, current.chatOrder, session),
        }));
      },
      setMessagesForChat: (chatId, messages) => {
        if (!chatId) return;

        const normalized = Array.isArray(messages) ? messages : [];
        const latest = normalized[normalized.length - 1] || null;
        const previousSession = get().chatsById[chatId];
        const now = Date.now();

        set((state) => ({
          messagesByChatId: {
            ...state.messagesByChatId,
            [chatId]: normalized,
          },
          chatsById: previousSession
            ? {
                ...state.chatsById,
                [chatId]: {
                  ...previousSession,
                  updatedAt: latest?.createdAt || previousSession.updatedAt || now,
                  lastMessagePreview: latest?.content || previousSession.lastMessagePreview || '',
                },
              }
            : state.chatsById,
        }));
      },
      getMessagesForChat: (chatId) => {
        if (!chatId) return [];
        return get().messagesByChatId[chatId] || [];
      },
      getDraft: (chatId) => {
        const key = getDraftKey(chatId ?? get().selectedChatId);
        return get().draftsByChatKey[key] || '';
      },
      clearDraft: (chatId) =>
        set((state) => {
          const key = getDraftKey(chatId ?? state.selectedChatId);
          if (!state.draftsByChatKey[key]) return state;

          const nextDrafts = { ...state.draftsByChatKey };
          delete nextDrafts[key];
          return {
            draftsByChatKey: nextDrafts,
          };
        }),
      clearChatMessages: (chatId) => {
        if (!chatId) return;

        set((state) => ({
          messagesByChatId: {
            ...state.messagesByChatId,
            [chatId]: [],
          },
          chatsById: state.chatsById[chatId]
            ? {
                ...state.chatsById,
                [chatId]: {
                  ...state.chatsById[chatId],
                  title: 'New chat',
                  updatedAt: Date.now(),
                  lastMessagePreview: '',
                  titled: false,
                },
              }
            : state.chatsById,
        }));
      },
      resetForAuthUser: (uid) =>
        set((state) => {
          if (state.ownerUid === uid) {
            return {
              sendingChatId: null,
              lastError: null,
            };
          }

          return {
            ownerUid: uid,
            currentView: 'home',
            selectedChatId: null,
            chatsLoaded: false,
            draftsByChatKey: {},
            sendingChatId: null,
            lastError: null,
            chatsById: {},
            chatOrder: [],
            messagesByChatId: {},
          };
        }),
    }),
    {
      name: 'travelmate-chat-store',
      version: 2,
      storage: appStorage,
      migrate: (persistedState, version) => {
        const state = (persistedState || {}) as Partial<PersistedChatState> & { draft?: string };

        if (version === 2) {
          return state;
        }

        const legacyDraft = String(state.draft || '');
        return {
          ...state,
          draftsByChatKey: legacyDraft ? { [NEW_CHAT_DRAFT_KEY]: legacyDraft } : state.draftsByChatKey || {},
        };
      },
      partialize: (state) => buildPersistedChatState(state),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);