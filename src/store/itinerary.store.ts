import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { detectItineraryText } from '../features/itineraries/logic/itineraryDetect';
import { deriveItineraryTitle } from '../features/itineraries/logic/itineraryTitle';
import { extractTripMetaFromText } from '../features/itineraries/logic/tripMeta';
import {
  deleteItineraryFromFirestore,
  saveItineraryToFirestore,
  updateItineraryInFirestore,
  type FirestoreItineraryRecord,
  type UpdateItineraryInput,
} from '../services/firebase/itinerary.service';
import { appStorage } from './storage';
import { extractMapStopsJson } from '../features/chat/logic/messageNormalization';

export type SavedItineraryRecord = FirestoreItineraryRecord;

type SaveGeneratedItineraryInput = {
  uid: string;
  chatId?: string | null;
  prompt?: string;
  text: string;
};

type SaveGeneratedItineraryResult =
  | { ok: true; itineraryId: string; alreadySaved: boolean }
  | { ok: false; reason: 'not-itinerary' | 'missing-user' | 'save-failed'; message: string };

type ItineraryState = {
  hasHydrated: boolean;
  loading: boolean;
  saving: boolean;
  error: string | null;
  selectedItineraryId: string | null;
  itineraryOrder: string[];
  itinerariesById: Record<string, SavedItineraryRecord>;
  setHasHydrated: (value: boolean) => void;
  setLoading: (value: boolean) => void;
  setError: (value: string | null) => void;
  hydrateItineraries: (rows: SavedItineraryRecord[]) => void;
  saveGeneratedItinerary: (input: SaveGeneratedItineraryInput) => Promise<SaveGeneratedItineraryResult>;
  updateItinerary: (itineraryId: string, updates: UpdateItineraryInput) => Promise<{ ok: true } | { ok: false; message: string }>;
  deleteItinerary: (itineraryId: string) => Promise<{ ok: true } | { ok: false; message: string }>;
  selectItinerary: (itineraryId: string | null) => void;
  getItineraryById: (itineraryId: string | null | undefined) => SavedItineraryRecord | null;
  findSavedItineraryId: (chatId: string | null | undefined, text: string) => string | null;
  clearError: () => void;
};

function buildOrder(rows: SavedItineraryRecord[]): string[] {
  return [...rows]
    .sort((a, b) => {
      const left = b.updatedAt || b.createdAt || 0;
      const right = a.updatedAt || a.createdAt || 0;
      return left - right;
    })
    .map((item) => item.id);
}

function buildById(rows: SavedItineraryRecord[]): Record<string, SavedItineraryRecord> {
  return rows.reduce<Record<string, SavedItineraryRecord>>((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {});
}

export const useItineraryStore = create<ItineraryState>()(
  persist(
    (set, get) => ({
      hasHydrated: false,
      loading: false,
      saving: false,
      error: null,
      selectedItineraryId: null,
      itineraryOrder: [],
      itinerariesById: {},
      setHasHydrated: (value) => set({ hasHydrated: value }),
      setLoading: (value) => set({ loading: value }),
      setError: (value) => set({ error: value }),
      hydrateItineraries: (rows) => {
        const normalized = Array.isArray(rows) ? rows.filter(Boolean) : [];
        const nextById = buildById(normalized);
        const nextOrder = buildOrder(normalized);
        const currentSelectedId = get().selectedItineraryId;
        const nextSelectedId = currentSelectedId && nextById[currentSelectedId] ? currentSelectedId : nextOrder[0] || null;

        set({
          loading: false,
          error: null,
          itinerariesById: nextById,
          itineraryOrder: nextOrder,
          selectedItineraryId: nextSelectedId,
        });
      },
      saveGeneratedItinerary: async ({ uid, chatId = null, prompt = '', text }) => {
        if (!uid) {
          return {
            ok: false,
            reason: 'missing-user',
            message: 'Please sign in before saving an itinerary.',
          };
        }

        const rawReply = String(text || '').trim();
        const parsedMap = extractMapStopsJson(rawReply);
        const normalizedText = String(parsedMap.cleanText || rawReply).trim();

        if (!detectItineraryText(normalizedText)) {
        return {
            ok: false,
            reason: 'not-itinerary',
            message: 'This reply does not look like a saveable itinerary yet.',
        };
        }

        const existingId = get().findSavedItineraryId(chatId, normalizedText);
        if (existingId) {
          set({ selectedItineraryId: existingId });
          return {
            ok: true,
            itineraryId: existingId,
            alreadySaved: true,
          };
        }

        const meta = extractTripMetaFromText(normalizedText);
        const title =
          deriveItineraryTitle({
            prompt: meta.destination || prompt,
            tripStart: meta.startISO,
            tripEnd: meta.endISO,
          }) || 'Saved itinerary';

        set({ saving: true, error: null });

        try {
          const saved = await saveItineraryToFirestore({
            uid,
            chatId,
            title,
            prompt,
            text: normalizedText,
            tripStart: meta.startISO,
            tripEnd: meta.endISO,
            anchor: parsedMap.anchor,
            mapStops: parsedMap.mapStops,
            });

          set((state) => ({
            saving: false,
            error: null,
            selectedItineraryId: saved.id,
            itineraryOrder: state.itineraryOrder.includes(saved.id)
              ? state.itineraryOrder
              : [saved.id, ...state.itineraryOrder],
            itinerariesById: {
              ...state.itinerariesById,
              [saved.id]: saved,
            },
          }));

          return {
            ok: true,
            itineraryId: saved.id,
            alreadySaved: false,
          };
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unable to save itinerary right now.';
          set({ error: message });
          return {
            ok: false,
            reason: 'save-failed',
            message,
          };
        } finally {
          set({ saving: false });
        }
      },
      updateItinerary: async (itineraryId, updates) => {
        const targetId = String(itineraryId || '').trim();
        if (!targetId) return { ok: false, message: 'Missing itinerary id.' };

        try {
          await updateItineraryInFirestore(targetId, updates);

          set((state) => {
            const existing = state.itinerariesById[targetId];
            if (!existing) return state;

            const updated: SavedItineraryRecord = {
              ...existing,
              ...(updates.title !== undefined ? { title: String(updates.title || 'Saved itinerary').trim() || 'Saved itinerary' } : {}),
              ...(updates.text !== undefined ? { text: String(updates.text || '').trim() } : {}),
              ...(updates.tripStart !== undefined ? { tripStart: updates.tripStart } : {}),
              ...(updates.tripEnd !== undefined ? { tripEnd: updates.tripEnd } : {}),
              ...(updates.done !== undefined ? { done: !!updates.done } : {}),
              updatedAt: Date.now(),
            };

            return {
              error: null,
              itinerariesById: {
                ...state.itinerariesById,
                [targetId]: updated,
              },
            };
          });

          return { ok: true };
        } catch (error) {
          return {
            ok: false,
            message: error instanceof Error ? error.message : 'Unable to update itinerary right now.',
          };
        }
      },
      deleteItinerary: async (itineraryId) => {
        const targetId = String(itineraryId || '').trim();
        if (!targetId) return { ok: false, message: 'Missing itinerary id.' };

        try {
          await deleteItineraryFromFirestore(targetId);

          set((state) => {
            const nextById = { ...state.itinerariesById };
            delete nextById[targetId];
            const nextOrder = state.itineraryOrder.filter((id) => id !== targetId);

            return {
              error: null,
              selectedItineraryId:
                state.selectedItineraryId === targetId ? nextOrder[0] || null : state.selectedItineraryId,
              itineraryOrder: nextOrder,
              itinerariesById: nextById,
            };
          });

          return { ok: true };
        } catch (error) {
          return {
            ok: false,
            message: error instanceof Error ? error.message : 'Unable to delete itinerary right now.',
          };
        }
      },
      selectItinerary: (itineraryId) => set({ selectedItineraryId: itineraryId }),
      getItineraryById: (itineraryId) => {
        const id = String(itineraryId || '').trim();
        return id ? get().itinerariesById[id] || null : null;
      },
      findSavedItineraryId: (chatId, text) => {
        const normalizedText = String(text || '').trim();
        if (!normalizedText) return null;

        const state = get();
        const match = state.itineraryOrder
          .map((id) => state.itinerariesById[id])
          .find((item) => item && item.chatId === (chatId ?? null) && item.text === normalizedText);

        return match?.id || null;
      },
      clearError: () => set({ error: null }),
    }),
    {
      name: 'travelmate-itinerary-store',
      storage: appStorage,
      partialize: (state) => ({
        selectedItineraryId: state.selectedItineraryId,
        itineraryOrder: state.itineraryOrder,
        itinerariesById: state.itinerariesById,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);