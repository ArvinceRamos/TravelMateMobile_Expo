import React, { useEffect } from 'react';
import { onIdTokenChanged, type User } from 'firebase/auth';
import { auth } from '../../../config/firebase';
import { useAuthStore } from '../store/auth.store';
import { useChatStore } from '../../../store/chat.store';
import { useSettingsStore } from '../../../store/settings.store';

function hasPasswordProvider(user: User | null | undefined) {
  const providers = Array.isArray(user?.providerData) ? user.providerData : [];
  return providers.some((item) => item?.providerId === 'password');
}

export default function AuthBootstrap() {
  const setLoading = useAuthStore((state) => state.setLoading);
  const setSignedIn = useAuthStore((state) => state.setSignedIn);
  const setNeedsEmailVerification = useAuthStore((state) => state.setNeedsEmailVerification);
  const setSignedOut = useAuthStore((state) => state.setSignedOut);
  const setError = useAuthStore((state) => state.setError);
  const resetForAuthUser = useChatStore((state) => state.resetForAuthUser);
  const resetSettingsForAuthUser = useSettingsStore((state) => state.resetForAuthUser);
  const chatHasHydrated = useChatStore((state) => state.hasHydrated);
  const settingsHasHydrated = useSettingsStore((state) => state.hasHydrated);

  useEffect(() => {
    if (!chatHasHydrated || !settingsHasHydrated) return;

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

        if (hasPasswordProvider(user) && !user.emailVerified) {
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
    chatHasHydrated,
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