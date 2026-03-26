import React from 'react';
import LoginScreen from './LoginScreen';
import SignupScreen from './SignupScreen';
import AuthScaffold from '../components/AuthScaffold';
import { useAuthStore } from '../store/auth.store';

export default function AuthEntryScreen() {
  const screenMode = useAuthStore((state) => state.screenMode);
  const setScreenMode = useAuthStore((state) => state.setScreenMode);

  if (screenMode === 'login') {
    return <LoginScreen />;
  }

  if (screenMode === 'signup') {
    return <SignupScreen />;
  }

  return <AuthScaffold variant="selection" onModeChange={setScreenMode} />;
}