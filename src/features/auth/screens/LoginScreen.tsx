import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import AuthScaffold from '../components/AuthScaffold';
import { ErrorNotice, FormField, InfoNotice, PrimaryButton, TextLink } from '../components/AuthFormParts';
import { loginWithEmail } from '../services/auth.service';
import { useAuthStore } from '../store/auth.store';
import { theme } from '../../../config/theme';

export default function LoginScreen() {
  const setScreenMode = useAuthStore((state) => state.setScreenMode);
  const setError = useAuthStore((state) => state.setError);
  const clearError = useAuthStore((state) => state.clearError);
  const status = useAuthStore((state) => state.status);
  const authError = useAuthStore((state) => state.error);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const statusNote = useMemo(() => {
    if (status === 'signed_out') {
      return 'Sign in to save chats and itineraries across devices.';
    }

    if (status === 'error' && authError) {
      return authError;
    }

    return 'Use your verified email account to continue into TravelMate AI.';
  }, [authError, status]);

  async function handleLogin() {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    clearError();

    if (!cleanEmail) {
      setError('Please enter your email.');
      return;
    }

    if (!cleanPassword) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);

    try {
      await loginWithEmail({
        email: cleanEmail,
        password: cleanPassword,
      });
      setPassword('');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleGoToSignup() {
    clearError();
    setPassword('');
    setScreenMode('signup');
  }

  return (
    <AuthScaffold
      eyebrow="Phase 5 Auth"
      title="Log in"
      subtitle="Saved chats, itineraries, and account state stay tied to your Firebase account."
    >
      <InfoNotice message={statusNote} tone={status === 'error' ? 'neutral' : 'neutral'} />
      <ErrorNotice message={status === 'error' ? authError : null} />

      <FormField
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        keyboardType="email-address"
      />

      <FormField
        label="Password"
        value={password}
        onChangeText={setPassword}
        placeholder="Enter your password"
        secureTextEntry
      />

      <PrimaryButton label="Log in" onPress={handleLogin} loading={submitting} />

      <View style={styles.footerRow}>
        <Text style={styles.footerText}>No account yet?</Text>
        <TextLink label="Create account" onPress={handleGoToSignup} disabled={submitting} />
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  footerRow: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    flexWrap: 'wrap',
  },
  footerText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
  },
});