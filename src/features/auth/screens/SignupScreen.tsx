import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import AuthScaffold from '../components/AuthScaffold';
import {
  ErrorNotice,
  FormField,
  GoogleButton,
  InfoNotice,
  OrDivider,
  PrimaryButton,
  TextLink,
} from '../components/AuthFormParts';
import { signInWithGoogle, signupWithEmail } from '../services/auth.service';
import { useAuthStore } from '../store/auth.store';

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
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [googleInfo, setGoogleInfo] = useState<string | null>(null);

  async function handleSignup() {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();
    const cleanConfirmPassword = confirmPassword.trim();

    clearError();
    setGoogleInfo(null);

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

  async function handleGoogleSignup() {
    clearError();
    setGoogleInfo(null);
    setGoogleSubmitting(true);

    try {
      const result = await signInWithGoogle();

      if (result.cancelled) {
        setGoogleInfo('Google sign-up canceled.');
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Google sign up failed.');
    } finally {
      setGoogleSubmitting(false);
    }
  }

  function handleGoToLogin() {
    clearError();
    setGoogleInfo(null);
    setScreenMode('login');
  }

  function handleBackToSelection() {
    clearError();
    setGoogleInfo(null);
    setScreenMode('selection');
  }

  const formBusy = submitting || googleSubmitting;

  return (
    <AuthScaffold
      variant="form"
      eyebrow="Create your account"
      title="Sign Up"
      subtitle="Start saving chats and itineraries."
      mode="signup"
      onModeChange={setScreenMode}
      onBack={handleBackToSelection}
    >
      <GoogleButton
        label="Sign up with Google"
        onPress={handleGoogleSignup}
        disabled={submitting}
        loading={googleSubmitting}
      />

      <OrDivider />

      <ErrorNotice message={authError} />
      {googleInfo ? <InfoNotice message={googleInfo} /> : null}
      <InfoNotice message="Email sign up requires verification before entering the app. Google sign up continues immediately." />

      <FormField
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder="Your name"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        editable={!googleSubmitting}
      />

      <FormField
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        editable={!googleSubmitting}
      />

      <FormField
        label="Password"
        value={password}
        onChangeText={setPassword}
        placeholder="Create a password"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        editable={!googleSubmitting}
      />

      <FormField
        label="Confirm password"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        placeholder="Confirm your password"
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
        editable={!googleSubmitting}
      />

      <PrimaryButton
        label="Create account"
        onPress={handleSignup}
        loading={submitting}
        disabled={googleSubmitting}
      />

      <View style={styles.footerRow}>
        <Text style={styles.footerText}>Already have an account?</Text>
        <TextLink label="Login" onPress={handleGoToLogin} disabled={formBusy} />
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    marginTop: 2,
  },
  footerText: {
    color: 'rgba(17, 24, 39, 0.58)',
    fontSize: 14,
    fontWeight: '700',
  },
});