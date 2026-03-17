export const theme = {
  colors: {
    background: '#0B1020',
    surface: '#121A2F',
    surfaceSoft: '#18223B',
    border: '#26324D',
    primary: '#4DA3FF',
    text: '#F5F7FB',
    textSecondary: '#A9B4CC',
    success: '#3DD598',
    warning: '#F6C453',
    danger: '#FF6B6B',
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
  },
  radius: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
  },
  fontSize: {
    sm: 12,
    md: 14,
    lg: 18,
    xl: 24,
    xxl: 32,
  },
};

export type AppTheme = typeof theme;