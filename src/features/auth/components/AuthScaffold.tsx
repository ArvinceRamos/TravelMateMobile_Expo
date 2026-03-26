import React from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import AppScreen from '../../../components/common/AppScreen';
import KeyboardResponsiveScrollView from '../../../components/common/KeyboardResponsiveScrollView';

const BRAND_GREEN = '#00FA9A';

const authColors = {
  background: BRAND_GREEN,
  shell: '#F6F6F1',
  shellBorder: 'rgba(17, 24, 39, 0.08)',
  text: '#111827',
  textMuted: 'rgba(17, 24, 39, 0.60)',
  textSoft: 'rgba(17, 24, 39, 0.72)',
  mintSoft: '#DFFBF1',
  mintLine: 'rgba(0, 250, 154, 0.18)',
  card: '#F2FBF7',
  cardBorder: 'rgba(17, 24, 39, 0.10)',
  white: '#FFFFFF',
  dark: '#1E293B',
  input: '#DDE5F2',
  neutral: '#F7F7F7',
};

export const authTheme = {
  colors: authColors,
  radius: {
    shell: 28,
    card: 24,
    pill: 999,
    field: 18,
    chip: 14,
  },
  shadow: {
    shell: {
      shadowColor: '#0F172A',
      shadowOpacity: 0.16,
      shadowRadius: 26,
      shadowOffset: { width: 0, height: 14 },
      elevation: 8,
    },
    card: {
      shadowColor: '#0F172A',
      shadowOpacity: 0.10,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 10 },
      elevation: 5,
    },
  },
};

function BrandBlock({ compact }: { compact: boolean }) {
  return (
    <View style={[styles.brandCard, compact ? styles.brandCardCompact : null]}>
      <View style={styles.logoWrap}>
        <View style={styles.logoOuterRing}>
          <View style={styles.logoInnerBadge}>
            <Text style={styles.logoText}>TM</Text>
          </View>
        </View>
      </View>

      <View style={styles.brandTextBlock}>
        <View style={styles.brandTitleRow}>
          <Text style={styles.brandTitleMain}>TravelMate</Text>
          <Text style={styles.brandTitleAccent}> AI</Text>
        </View>
        <Text style={styles.brandSubtitle}>Plan faster. Travel smarter.</Text>
      </View>
    </View>
  );
}

function FeatureBlock({ compact }: { compact: boolean }) {
  return (
    <View style={[styles.featureCard, compact ? styles.featureCardCompact : null]}>
      <View style={styles.featureHeader}>
        <View style={styles.featureBadge}>
          <Text style={styles.featureBadgeText}>✦</Text>
        </View>
        <Text style={styles.featureHeaderTitle}>Everything in one place</Text>
      </View>

      <View style={styles.featureList}>
        <View style={styles.featureItem}>
          <View style={styles.featureIcon}>
            <Text style={styles.featureIconText}>🤖</Text>
          </View>
          <View style={styles.featureContent}>
            <Text style={styles.featureTitle}>AI-driven personalized suggestions</Text>
            <Text style={styles.featureDescription}>Recommendations tailored to your travel preferences.</Text>
          </View>
        </View>

        <View style={styles.featureItem}>
          <View style={styles.featureIcon}>
            <Text style={styles.featureIconText}>⚡</Text>
          </View>
          <View style={styles.featureContent}>
            <Text style={styles.featureTitle}>Generate itineraries in seconds</Text>
            <Text style={styles.featureDescription}>Build day-by-day travel plans faster.</Text>
          </View>
        </View>

        <View style={styles.featureItem}>
          <View style={styles.featureIcon}>
            <Text style={styles.featureIconText}>🧭</Text>
          </View>
          <View style={styles.featureContent}>
            <Text style={styles.featureTitle}>Navigate stress-free</Text>
            <Text style={styles.featureDescription}>Get route guidance and local travel insights.</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

function StatsRow() {
  return (
    <View style={styles.statsRow}>
      <View style={styles.statCard}>
        <Text style={styles.statValue}>AI-Powered</Text>
        <Text style={styles.statLabel}>Smart travel help</Text>
      </View>
      <View style={styles.statCard}>
        <Text style={styles.statValue}>190+</Text>
        <Text style={styles.statLabel}>Countries</Text>
      </View>
      <View style={styles.statCard}>
        <Text style={styles.statValue}>24/7</Text>
        <Text style={styles.statLabel}>Access</Text>
      </View>
    </View>
  );
}

function SelectionButtons({
  onModeChange,
}: {
  onModeChange: (mode: 'login' | 'signup') => void;
}) {
  return (
    <View style={styles.selectionButtonsRow}>
      <Pressable
        onPress={() => onModeChange('login')}
        style={({ pressed }) => [
          styles.selectionButton,
          styles.selectionButtonPrimary,
          pressed ? styles.pressed : null,
        ]}
      >
        <Text style={styles.selectionButtonPrimaryText}>Login</Text>
      </Pressable>

      <Pressable
        onPress={() => onModeChange('signup')}
        style={({ pressed }) => [
          styles.selectionButton,
          styles.selectionButtonSecondary,
          pressed ? styles.pressed : null,
        ]}
      >
        <Text style={styles.selectionButtonSecondaryText}>Sign Up</Text>
      </Pressable>
    </View>
  );
}

export default function AuthScaffold({
  variant,
  eyebrow,
  title,
  subtitle,
  children,
  mode,
  onModeChange,
  onBack,
}: {
  variant: 'selection' | 'form';
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  children?: ReactNode;
  mode?: 'login' | 'signup';
  onModeChange?: (mode: 'selection' | 'login' | 'signup') => void;
  onBack?: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const compact = width < 380;
  const showStats = height >= 860;

  if (variant === 'selection') {
    return (
      <AppScreen edges={['top', 'left', 'right', 'bottom']}>
        <View style={styles.screen}>
          <View style={styles.selectionContainer}>
            <View style={styles.selectionShell}>
              <View style={styles.selectionTopPanel}>
                <BrandBlock compact={compact} />
                <FeatureBlock compact={compact} />
                {showStats ? <StatsRow /> : null}
              </View>

              <View style={styles.selectionBottomPanel}>
                {onModeChange ? <SelectionButtons onModeChange={onModeChange} /> : null}
              </View>
            </View>
          </View>
        </View>
      </AppScreen>
    );
  }

  return (
    <AppScreen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.screen}>
        <KeyboardResponsiveScrollView
          contentContainerStyle={styles.formScrollContent}
          bottomSpacing={20}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.formCard}>
            <View style={styles.formHeaderRow}>
              <View style={styles.formHeaderTextBlock}>
                {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              </View>

              {onBack ? (
                <Pressable onPress={onBack} style={({ pressed }) => [styles.backInlineButton, pressed ? styles.pressed : null]}>
                  <Text style={styles.backInlineButtonText}>←</Text>
                </Pressable>
              ) : null}
            </View>

            {title ? <Text style={styles.title}>{title}</Text> : null}

            {onModeChange && mode ? (
              <View style={styles.modeDock}>
                <Pressable
                  onPress={() => onModeChange('login')}
                  style={[styles.modeButton, mode === 'login' ? styles.modeButtonActive : null]}
                >
                  <Text style={[styles.modeButtonText, mode === 'login' ? styles.modeButtonTextActive : null]}>
                    Login
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => onModeChange('signup')}
                  style={[styles.modeButton, mode === 'signup' ? styles.modeButtonActive : null]}
                >
                  <Text style={[styles.modeButtonText, mode === 'signup' ? styles.modeButtonTextActive : null]}>
                    Sign Up
                  </Text>
                </Pressable>
              </View>
            ) : null}

            <View style={styles.formSlot}>{children}</View>
          </View>
        </KeyboardResponsiveScrollView>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: authTheme.colors.background,
  },

  selectionContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 18,
  },
  selectionShell: {
    overflow: 'hidden',
    borderRadius: authTheme.radius.shell,
    borderWidth: 1,
    borderColor: authTheme.colors.shellBorder,
    backgroundColor: authTheme.colors.shell,
    ...authTheme.shadow.shell,
  },
  selectionTopPanel: {
    backgroundColor: authTheme.colors.shell,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 14,
    gap: 14,
  },
  selectionBottomPanel: {
    backgroundColor: 'rgba(255,255,255,0.86)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(17, 24, 39, 0.06)',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 18,
  },
  selectionButtonsRow: {
    flexDirection: 'row',
    gap: 14,
  },
  selectionButton: {
    flex: 1,
    minHeight: 58,
    borderRadius: authTheme.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  selectionButtonPrimary: {
    backgroundColor: authTheme.colors.dark,
  },
  selectionButtonSecondary: {
    backgroundColor: '#DDF7EC',
    borderWidth: 1,
    borderColor: 'rgba(17, 24, 39, 0.06)',
  },
  selectionButtonPrimaryText: {
    color: authTheme.colors.white,
    fontSize: 17,
    fontWeight: '900',
  },
  selectionButtonSecondaryText: {
    color: authTheme.colors.dark,
    fontSize: 17,
    fontWeight: '900',
  },

  brandCard: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: authTheme.radius.card,
    borderWidth: 1,
    borderColor: authTheme.colors.shellBorder,
    backgroundColor: 'rgba(255,255,255,0.72)',
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  brandCardCompact: {
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  logoWrap: {
    marginBottom: 10,
  },
  logoOuterRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: authTheme.colors.mintSoft,
    borderWidth: 1,
    borderColor: 'rgba(0, 250, 154, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoInnerBadge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: authTheme.colors.dark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    color: authTheme.colors.white,
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  brandTextBlock: {
    alignItems: 'center',
    gap: 4,
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandTitleMain: {
    color: authTheme.colors.text,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  brandTitleAccent: {
    color: '#12CF87',
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  brandSubtitle: {
    color: authTheme.colors.textMuted,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },

  featureCard: {
    borderRadius: authTheme.radius.card,
    borderWidth: 1,
    borderColor: authTheme.colors.shellBorder,
    backgroundColor: 'rgba(255,255,255,0.72)',
    padding: 16,
  },
  featureCardCompact: {
    padding: 14,
  },
  featureHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: authTheme.colors.mintLine,
  },
  featureBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: authTheme.colors.mintSoft,
    borderWidth: 1,
    borderColor: 'rgba(0, 250, 154, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureBadgeText: {
    color: authTheme.colors.dark,
    fontSize: 18,
  },
  featureHeaderTitle: {
    flex: 1,
    color: authTheme.colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  featureList: {
    gap: 14,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  featureIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: authTheme.colors.mintSoft,
    borderWidth: 1,
    borderColor: 'rgba(0, 250, 154, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureIconText: {
    fontSize: 15,
  },
  featureContent: {
    flex: 1,
    gap: 3,
  },
  featureTitle: {
    color: authTheme.colors.text,
    fontSize: 14,
    fontWeight: '900',
    lineHeight: 19,
  },
  featureDescription: {
    color: authTheme.colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },

  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    minHeight: 82,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: authTheme.colors.shellBorder,
    backgroundColor: 'rgba(255,255,255,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  statValue: {
    color: authTheme.colors.text,
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 4,
  },
  statLabel: {
    color: authTheme.colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },

  formScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 18,
  },
  formCard: {
    borderRadius: 26,
    borderWidth: 1,
    borderColor: authTheme.colors.cardBorder,
    backgroundColor: authTheme.colors.card,
    padding: 20,
    ...authTheme.shadow.card,
  },
  formHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 8,
  },
  formHeaderTextBlock: {
    flex: 1,
    gap: 4,
  },
  backInlineButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 2,
    paddingLeft: 4,
    paddingRight: 2,
    paddingBottom: 2,
  },
  backInlineButtonText: {
    color: 'rgba(17, 24, 39, 0.48)',
    fontSize: 28,
    fontWeight: '500',
    lineHeight: 28,
  },
  eyebrow: {
    color: '#111827',
    fontSize: 12,
    fontWeight: '900',
  },
  title: {
    color: authTheme.colors.text,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.8,
    marginBottom: 6,
  },
  subtitle: {
    color: authTheme.colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
  },
  modeDock: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  modeButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: authTheme.radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(17, 24, 39, 0.10)',
    backgroundColor: 'rgba(255,255,255,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  modeButtonActive: {
    backgroundColor: authTheme.colors.background,
    borderColor: 'rgba(0, 0, 0, 0.04)',
  },
  modeButtonText: {
    color: '#374151',
    fontSize: 15,
    fontWeight: '800',
  },
  modeButtonTextActive: {
    color: '#000000',
  },
  formSlot: {
    gap: 12,
  },
  pressed: {
    opacity: 0.88,
  },
});