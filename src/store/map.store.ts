import { create } from 'zustand';
import { extractMapStopsJson, type MapAnchor, type MapStop } from '../features/chat/logic/messageNormalization';
import type { LatLng, PlaceSuggestion, TransportMode } from '../services/api/maps';

export type MapPreviewState = {
  chatId: string | null;
  anchor: MapAnchor;
  stops: MapStop[];
  cleanReply: string;
};

export type SelectedPlace = PlaceSuggestion & {
  location: LatLng | null;
};

type MapState = {
  travelMode: TransportMode;
  originQuery: string;
  destinationQuery: string;
  originPlace: SelectedPlace | null;
  destinationPlace: SelectedPlace | null;
  activeItineraryId: string | null;
  preview: MapPreviewState | null;
  setTravelMode: (mode: TransportMode) => void;
  setRouteDraft: (input: { originQuery?: string; destinationQuery?: string }) => void;
  setOriginPlace: (place: SelectedPlace | null) => void;
  setDestinationPlace: (place: SelectedPlace | null) => void;
  clearOriginPlace: () => void;
  clearDestinationPlace: () => void;
  setActiveItinerary: (itineraryId: string | null) => void;
  setPreviewFromReply: (input: { chatId?: string | null; replyText: string }) => void;
  clearPreview: () => void;
  clearRouteDraft: () => void;
};

export const useMapStore = create<MapState>((set) => ({
  travelMode: 'drive',
  originQuery: '',
  destinationQuery: '',
  originPlace: null,
  destinationPlace: null,
  activeItineraryId: null,
  preview: null,
  setTravelMode: (mode) => set({ travelMode: mode }),
  setRouteDraft: ({ originQuery, destinationQuery }) =>
    set((state) => ({
      originQuery: originQuery ?? state.originQuery,
      destinationQuery: destinationQuery ?? state.destinationQuery,
    })),
    setOriginPlace: (place) =>
    set((state) => ({
      originPlace: place,
      originQuery: place ? place.description || place.title || '' : state.originQuery,
    })),
  setDestinationPlace: (place) =>
    set((state) => ({
      destinationPlace: place,
      destinationQuery: place ? place.description || place.title || '' : state.destinationQuery,
    })),
  clearOriginPlace: () =>
    set({
      originPlace: null,
    }),
  clearDestinationPlace: () =>
    set({
      destinationPlace: null,
    }),
  setActiveItinerary: (itineraryId) => set({ activeItineraryId: itineraryId }),
  setPreviewFromReply: ({ chatId = null, replyText }) => {
    const parsed = extractMapStopsJson(replyText);

    set({
      preview:
        parsed.anchor || parsed.mapStops?.length
          ? {
              chatId,
              anchor: parsed.anchor,
              stops: parsed.mapStops || [],
              cleanReply: parsed.cleanText,
            }
          : null,
    });
  },
  clearPreview: () => set({ preview: null }),
  clearRouteDraft: () =>
    set({
      originQuery: '',
      destinationQuery: '',
      originPlace: null,
      destinationPlace: null,
    }),
}));