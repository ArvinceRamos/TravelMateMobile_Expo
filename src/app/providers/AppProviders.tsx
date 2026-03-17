// src/app/providers/AppProviders.tsx
import React, { useEffect } from 'react';
import type { ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from './ThemeProvider';
import { NavigationProvider } from './NavigationProvider';
import AuthBootstrap from '../../features/auth/components/AuthBootstrap';
import NotificationsBootstrap from '../../features/notifications/components/NotificationsBootstrap';
import { useChatStore } from '../../store/chat.store';
import { useSettingsStore } from '../../store/settings.store';
import { useUiStore } from '../../store/ui.store';

function StoreBootstrap() {
  const chatHydrated = useChatStore((state) => state.hasHydrated);
  const settingsHydrated = useSettingsStore((state) => state.hasHydrated);
  const setAppBooted = useUiStore((state) => state.setAppBooted);
  const setStoresReady = useUiStore((state) => state.setStoresReady);

  useEffect(() => {
    setAppBooted(true);
  }, [setAppBooted]);

  useEffect(() => {
    setStoresReady(chatHydrated && settingsHydrated);
  }, [chatHydrated, settingsHydrated, setStoresReady]);

  return null;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <NavigationProvider>
            <StoreBootstrap />
            <AuthBootstrap />
            <NotificationsBootstrap />
            {children}
          </NavigationProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}