import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { createEmptyTravelProfileDraft, type TravelProfileDraft } from '../features/settings/utils/profileSummary';
import { appStorage } from './storage';

export type VoiceResponseMode = 'short' | 'detailed';

type SettingsState = {
  hasHydrated: boolean;
  ownerUid: string | null;
  voiceResponseMode: VoiceResponseMode;
  useLargeText: boolean;
  profileLoaded: boolean;
  profileLoading: boolean;
  profileSaving: boolean;
  photoUploading: boolean;
  profileError: string | null;
  profileDraft: TravelProfileDraft;
  setHasHydrated: (value: boolean) => void;
  setVoiceResponseMode: (mode: VoiceResponseMode) => void;
  setUseLargeText: (value: boolean) => void;
  setProfileLoaded: (value: boolean) => void;
  setProfileLoading: (value: boolean) => void;
  setProfileSaving: (value: boolean) => void;
  setPhotoUploading: (value: boolean) => void;
  setProfileError: (value: string | null) => void;
  updateProfileDraft: (patch: Partial<TravelProfileDraft>) => void;
  hydrateProfileDraft: (profile: TravelProfileDraft) => void;
  resetForAuthUser: (uid: string | null) => void;
};

const emptyProfile = createEmptyTravelProfileDraft();

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      hasHydrated: false,
      ownerUid: null,
      voiceResponseMode: 'short',
      useLargeText: false,
      profileLoaded: false,
      profileLoading: false,
      profileSaving: false,
      photoUploading: false,
      profileError: null,
      profileDraft: emptyProfile,

      setHasHydrated: (value) => set({ hasHydrated: value }),
      setVoiceResponseMode: (mode) => set({ voiceResponseMode: mode }),
      setUseLargeText: (value) => set({ useLargeText: value }),
      setProfileLoaded: (value) => set({ profileLoaded: value }),
      setProfileLoading: (value) => set({ profileLoading: value }),
      setProfileSaving: (value) => set({ profileSaving: value }),
      setPhotoUploading: (value) => set({ photoUploading: value }),
      setProfileError: (value) => set({ profileError: value }),

      updateProfileDraft: (patch) =>
        set((state) => ({
          profileDraft: {
            ...state.profileDraft,
            ...patch,
          },
        })),

      hydrateProfileDraft: (profile) =>
        set({
          profileDraft: {
            ...emptyProfile,
            ...profile,
          },
          profileLoaded: true,
          profileLoading: false,
          profileError: null,
        }),

      resetForAuthUser: (uid) =>
        set((state) => {
          if (state.ownerUid === uid) {
            return {
              profileLoading: false,
              profileSaving: false,
              photoUploading: false,
              profileError: null,
            };
          }

          return {
            ownerUid: uid,
            profileLoaded: false,
            profileLoading: false,
            profileSaving: false,
            photoUploading: false,
            profileError: null,
            profileDraft: emptyProfile,
          };
        }),
    }),
    {
      name: 'travelmate-settings-store',
      storage: appStorage,
      partialize: (state) => ({
        ownerUid: state.ownerUid,
        voiceResponseMode: state.voiceResponseMode,
        useLargeText: state.useLargeText,
        profileDraft: state.profileDraft,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);