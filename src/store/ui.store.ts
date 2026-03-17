import { create } from 'zustand';

type UiState = {
  appBooted: boolean;
  storesReady: boolean;
  setAppBooted: (value: boolean) => void;
  setStoresReady: (value: boolean) => void;
};

export const useUiStore = create<UiState>((set) => ({
  appBooted: true,
  storesReady: false,
  setAppBooted: (value) => set({ appBooted: value }),
  setStoresReady: (value) => set({ storesReady: value }),
}));