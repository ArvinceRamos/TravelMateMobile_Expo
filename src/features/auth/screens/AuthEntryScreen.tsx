import React from 'react';
import LoginScreen from './LoginScreen';
import SignupScreen from './SignupScreen';
import { useAuthStore } from '../store/auth.store';

export default function AuthEntryScreen() {
  const screenMode = useAuthStore((state) => state.screenMode);

  if (screenMode === 'signup') {
    return <SignupScreen />;
  }

  return <LoginScreen />;
}