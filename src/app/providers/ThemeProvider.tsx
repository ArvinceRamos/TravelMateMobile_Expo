import React, { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { theme, type AppTheme } from '../../config/theme';

const ThemeContext = createContext<AppTheme>(theme);

export function ThemeProvider({ children }: { children: ReactNode }) {
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
