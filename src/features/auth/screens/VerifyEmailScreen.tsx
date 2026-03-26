import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import AuthScaffold from '../components/AuthScaffold';
import { ErrorNotice, FormField, InfoNotice, PrimaryButton, SecondaryButton } from '../components/AuthFormParts';
import {
  logout,
  refreshCurrentUserVerification,
  resendCurrentUserVerificationEmail,
} from '../services/auth.service';
import { useAuthStore } from '../store/auth.store';
import { theme } from '../../../config/theme';

export default function VerifyEmailScreen() {
  const user = useAuthStore((state) => state.user);
  const signupDraft = useAuthStore((state) => state.signupDraft);
  const authError = useAuthStore((state) => state.error);
  const setError = useAuthStore((state) => state.setError);
  const clearError = useAuthStore((state) => state.clearError);
  const setScreenMode = useAuthStore((state) => state.setScreenMode);
  const clearSignupDraft = useAuthStore((state) => state.clearSignupDraft);

  const [infoMessage, setInfoMessage] = useState(
    'We sent a verification email. Check inbox or spam, then return here.',
  );
  const [refreshing, setRefreshing] = useState(false);
  const [resending, setResending] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const emailValue = useMemo(() => {
    return user?.email || signupDraft.email || '';
  }, [signupDraft.email, user?.email]);

  async function handleRefreshStatus() {
    clearError();
    setRefreshing(true);

    try {
      const result = await refreshCurrentUserVerification();

      if (result.verified) {
        setInfoMessage('Email verified successfully. You can now continue.');
        return;
      }

      setInfoMessage(
        'Still waiting for verification. Open the link from your email, then tap refresh again.',
      );
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not refresh verification status.');
    } finally {
      setRefreshing(false);
    }
  }

  async function handleResend() {
    clearError();
    setResending(true);

    try {
      const result = await resendCurrentUserVerificationEmail();
      setInfoMessage(result.message);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not resend verification email.');
    } finally {
      setResending(false);
    }
  }

  async function handleBackToLogin() {
    clearError();
    setLoggingOut(true);

    try {
      await logout();
      clearSignupDraft();
      setScreenMode('login');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not return to login.');
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <AuthScaffold
      variant="form"
      eyebrow="Phase 5 Auth"
      title="Verify your email"
      subtitle="Your account exists, but TravelMate AI should only continue after your email is verified."
    >
      <InfoNotice
        message={infoMessage}
        tone={infoMessage.includes('successfully') ? 'success' : 'neutral'}
      />
      <ErrorNotice message={authError} />

      <FormField
        label="Pending email"
        value={emailValue}
        placeholder="Email address"
        editable={false}
      />

      <View style={styles.stepList}>
        <Text style={styles.stepTitle}>What to do now</Text>
        <Text style={styles.stepItem}>1. Open your verification email.</Text>
        <Text style={styles.stepItem}>2. Tap the verification link.</Text>
        <Text style={styles.stepItem}>3. Return here and refresh status.</Text>
      </View>

      <PrimaryButton
        label="I verified my email"
        onPress={handleRefreshStatus}
        loading={refreshing}
      />
      <SecondaryButton
        label="Resend verification email"
        onPress={handleResend}
        disabled={resending || loggingOut}
      />
      <SecondaryButton
        label="Back to login"
        onPress={handleBackToLogin}
        disabled={refreshing || resending || loggingOut}
      />
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  stepList: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    padding: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  stepTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
    marginBottom: theme.spacing.xs,
  },
  stepItem: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
});