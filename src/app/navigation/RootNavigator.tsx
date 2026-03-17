import React from 'react';
import { MainTabNavigator } from './MainTabNavigator';
import { useAuthStore } from '../../features/auth/store/auth.store';
import AuthEntryScreen from '../../features/auth/screens/AuthEntryScreen';
import VerifyEmailScreen from '../../features/auth/screens/VerifyEmailScreen';
import AuthLoadingScreen from '../../features/auth/screens/AuthLoadingScreen';

export function RootNavigator() {
  const bootstrapped = useAuthStore((state) => state.bootstrapped);
  const status = useAuthStore((state) => state.status);

  if (!bootstrapped || status === 'idle' || status === 'loading') {
    return <AuthLoadingScreen />;
  }

  if (status === 'needs_email_verification') {
    return <VerifyEmailScreen />;
  }

  if (status === 'signed_in') {
    return <MainTabNavigator />;
  }

  return <AuthEntryScreen />;
}