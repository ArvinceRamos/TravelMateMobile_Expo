import React, { useEffect } from 'react';
import { onIdTokenChanged } from 'firebase/auth';
import { auth } from '../../../config/firebase';
import { useAuthStore } from '../store/auth.store';
import { useChatStore } from '../../../store/chat.store';
import { useSettingsStore } from '../../../store/settings.store';

export default function AuthBootstrap() {
  const setLoading = useAuthStore((state) => state.setLoading);
  const setSignedIn = useAuthStore((state) => state.setSignedIn);
  const setNeedsEmailVerification = useAuthStore((state) => state.setNeedsEmailVerification);
  const setSignedOut = useAuthStore((state) => state.setSignedOut);
  const setError = useAuthStore((state) => state.setError);
  const resetForAuthUser = useChatStore((state) => state.resetForAuthUser);
  const resetSettingsForAuthUser = useSettingsStore((state) => state.resetForAuthUser);
  const settingsHasHydrated = useSettingsStore((state) => state.hasHydrated);

  useEffect(() => {
    if (!settingsHasHydrated) return;

    setLoading();

    const unsubscribe = onIdTokenChanged(
      auth,
      (user) => {
        if (!user) {
          resetForAuthUser(null);
          resetSettingsForAuthUser(null);
          setSignedOut();
          return;
        }

        resetForAuthUser(user.uid);
        resetSettingsForAuthUser(user.uid);

        if (!user.emailVerified) {
          setNeedsEmailVerification(user);
          return;
        }

        setSignedIn(user);
      },
      (error) => {
        setError(error?.message || 'Auth bootstrap failed.');
      },
    );

    return unsubscribe;
  }, [
    resetForAuthUser,
    resetSettingsForAuthUser,
    setError,
    setLoading,
    setNeedsEmailVerification,
    setSignedIn,
    setSignedOut,
    settingsHasHydrated,
  ]);

  return null;
}