import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import AuthScaffold from '../components/AuthScaffold';
import { ErrorNotice, FormField, InfoNotice, PrimaryButton, TextLink } from '../components/AuthFormParts';
import { signupWithEmail } from '../services/auth.service';
import { useAuthStore } from '../store/auth.store';
import { theme } from '../../../config/theme';

export default function SignupScreen() {
  const setScreenMode = useAuthStore((state) => state.setScreenMode);
  const setSignupDraft = useAuthStore((state) => state.setSignupDraft);
  const clearError = useAuthStore((state) => state.clearError);
  const setError = useAuthStore((state) => state.setError);
  const authError = useAuthStore((state) => state.error);
  const signupDraft = useAuthStore((state) => state.signupDraft);

  const [name, setName] = useState(signupDraft.name || '');
  const [email, setEmail] = useState(signupDraft.email || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSignup() {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();
    const cleanConfirmPassword = confirmPassword.trim();

    clearError();

    if (!cleanName) {
      setError('Please enter your name.');
      return;
    }

    if (!cleanEmail) {
      setError('Please enter your email.');
      return;
    }

    if (!cleanPassword || !cleanConfirmPassword) {
      setError('Please enter and confirm your password.');
      return;
    }

    if (cleanPassword !== cleanConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);

    try {
      setSignupDraft({
        name: cleanName,
        email: cleanEmail,
      });

      await signupWithEmail({
        name: cleanName,
        email: cleanEmail,
        password: cleanPassword,
      });

      setPassword('');
      setConfirmPassword('');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Sign up failed.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleGoToLogin() {
    clearError();
    setScreenMode('login');
  }

  return (
    <AuthScaffold
      eyebrow="Phase 5 Auth"
      title="Create account"
      subtitle="Create your TravelMate AI account first, then verify your email before entering the app."
    >
      <InfoNotice message="After sign up, you will stay in a clear verify-email step until your account is ready." />
      <ErrorNotice message={authError} />

      <FormField
        label="Full name"
        value={name}
        onChangeText={setName}
        placeholder="Your name"
        autoCapitalize="words"
      />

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
        placeholder="At least 6 characters"
        secureTextEntry
      />

      <FormField
        label="Confirm password"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        placeholder="Re-enter password"
        secureTextEntry
      />

      <PrimaryButton label="Create account" onPress={handleSignup} loading={submitting} />

      <View style={styles.footerRow}>
        <Text style={styles.footerText}>Already have an account?</Text>
        <TextLink label="Log in" onPress={handleGoToLogin} disabled={submitting} />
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