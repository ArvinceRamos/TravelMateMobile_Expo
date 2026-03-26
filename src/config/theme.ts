export const theme = {
  colors: {
    background: '#09111F',
    surface: '#121C31',
    surfaceSoft: '#182640',
    surfaceMuted: '#1D2D4A',
    border: '#273855',
    borderStrong: '#385077',
    primary: '#2F7DF6',
    primarySoft: 'rgba(47, 125, 246, 0.16)',
    text: '#F5F7FB',
    textSecondary: '#A7B7D6',
    textMuted: '#8092B4',
    success: '#3DD598',
    warning: '#F6C453',
    danger: '#FF6B6B',
    overlay: 'rgba(7, 12, 24, 0.72)',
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
      shadowColor: '#020817',
      shadowOpacity: 0.24,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 10 },
      elevation: 5,
    },
    soft: {
      shadowColor: '#020817',
      shadowOpacity: 0.18,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 3,
    },
  },
  layout: {
    contentMaxWidth: 760,
  },
};

export type AppTheme = typeof theme;