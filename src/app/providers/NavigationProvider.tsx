// src/app/providers/NavigationProvider.tsx
import React from 'react';
import type { ReactNode } from 'react';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { navigationRef } from '../navigation/navigationRef';
import { useTheme } from './ThemeProvider';

export function NavigationProvider({ children }: { children: ReactNode }) {
  const appTheme = useTheme();

  const navTheme = {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      background: appTheme.colors.background,
      card: appTheme.colors.surface,
      border: appTheme.colors.border,
      primary: appTheme.colors.primary,
      text: appTheme.colors.text,
      notification: appTheme.colors.primary,
    },
  };

  return <NavigationContainer ref={navigationRef} theme={navTheme}>{children}</NavigationContainer>;
}