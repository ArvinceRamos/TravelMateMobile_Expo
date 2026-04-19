export const theme = {
  colors: {
    background: '#F5F5F0',
    surface: '#FFFFFF',
    surfaceSoft: '#FAFAFA',
    surfaceMuted: '#F3F4F6',
    border: '#E5E7EB',
    borderStrong: '#D1D5DB',
    primary: '#00D084',
    primarySoft: 'rgba(0, 208, 132, 0.12)',
    text: '#1A1A1A',
    textSecondary: '#6B7280',
    textMuted: '#98A2B3',
    success: '#00D084',
    warning: '#F59E0B',
    danger: '#EF4444',
    overlay: 'rgba(15, 23, 42, 0.18)',
  },
  spacing: {
    xs: 6,
    sm: 10,
    md: 16,
    lg: 20,
    xl: 28,
    xxl: 36,
  },
  radius: {
    sm: 10,
    md: 14,
    lg: 18,
    xl: 24,
    pill: 999,
  },
  fontSize: {
    xs: 11,
    sm: 13,
    md: 15,
    lg: 20,
    xl: 26,
    xxl: 34,
  },
  shadow: {
    card: {
      shadowColor: '#0F172A',
      shadowOpacity: 0.08,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 3,
    },
    soft: {
      shadowColor: '#0F172A',
      shadowOpacity: 0.05,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 2,
    },
  },
  layout: {
    contentMaxWidth: 760,
  },
};

export type AppTheme = typeof theme;