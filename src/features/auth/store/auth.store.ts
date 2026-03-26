import { create } from 'zustand';
import type { User } from 'firebase/auth';

type AuthStatus =
  | 'idle'
  | 'loading'
  | 'signed_in'
  | 'needs_email_verification'
  | 'signed_out'
  | 'error';

type AuthScreenMode = 'selection' | 'login' | 'signup';

type SignupDraft = {
  name: string;
  email: string;
};

type AuthState = {
  bootstrapped: boolean;
  status: AuthStatus;
  user: User | null;
  error: string | null;
  screenMode: AuthScreenMode;
  signupDraft: SignupDraft;
  setLoading: () => void;
  setSignedIn: (user: User) => void;
  setNeedsEmailVerification: (user: User) => void;
  setSignedOut: () => void;
  setError: (message: string) => void;
  setScreenMode: (mode: AuthScreenMode) => void;
  setSignupDraft: (draft: Partial<SignupDraft>) => void;
  clearSignupDraft: () => void;
  clearError: () => void;
};

export const useAuthStore = create<AuthState>((set) => ({
  bootstrapped: false,
  status: 'idle',
  user: null,
  error: null,
  screenMode: 'selection',
  signupDraft: {
    name: '',
    email: '',
  },
  setLoading: () =>
    set((state) => ({
      ...state,
      bootstrapped: false,
      status: 'loading',
      error: null,
    })),
  setSignedIn: (user) =>
    set((state) => ({
      ...state,
      bootstrapped: true,
      status: 'signed_in',
      user,
      error: null,
      screenMode: 'selection',
      signupDraft: {
        name: '',
        email: '',
      },
    })),
  setNeedsEmailVerification: (user) =>
    set((state) => ({
      ...state,
      bootstrapped: true,
      status: 'needs_email_verification',
      user,
      error: null,
    })),
  setSignedOut: () =>
    set((state) => ({
      ...state,
      bootstrapped: true,
      status: 'signed_out',
      user: null,
      error: null,
      screenMode: 'selection',
    })),
  setError: (message) =>
    set((state) => ({
      ...state,
      bootstrapped: true,
      status:
        state.status === 'idle' || state.status === 'loading'
          ? 'error'
          : state.status,
      error: message,
    })),
  setScreenMode: (mode) =>
    set((state) => ({
      ...state,
      screenMode: mode,
      error: null,
    })),
  setSignupDraft: (draft) =>
    set((state) => ({
      ...state,
      signupDraft: {
        ...state.signupDraft,
        ...draft,
      },
    })),
  clearSignupDraft: () =>
    set((state) => ({
      ...state,
      signupDraft: {
        name: '',
        email: '',
      },
    })),
  clearError: () =>
    set((state) => ({
      ...state,
      error: null,
    })),
}));