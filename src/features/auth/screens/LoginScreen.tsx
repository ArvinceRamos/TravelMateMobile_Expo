import React, { useMemo, useState } from 'react';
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
import { loginWithEmail, signInWithGoogle } from '../services/auth.service';
import { useAuthStore } from '../store/auth.store';

export default function LoginScreen() {
  const setScreenMode = useAuthStore((state) => state.setScreenMode);
  const setError = useAuthStore((state) => state.setError);
  const clearError = useAuthStore((state) => state.clearError);
  const status = useAuthStore((state) => state.status);
  const authError = useAuthStore((state) => state.error);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [googleInfo, setGoogleInfo] = useState<string | null>(null);

  const statusNote = useMemo(() => {
    if (authError) {
      return 'Check your details and try again.';
    }

    if (status === 'signed_out') {
      return 'Sign in to keep your chats, saved itineraries, and trip context synced across devices.';
    }

    return 'Use your verified email account or Google account to continue planning your trips.';
  }, [authError, status]);

  async function handleLogin() {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    clearError();
    setGoogleInfo(null);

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

  async function handleGoogleLogin() {
    clearError();
    setGoogleInfo(null);
    setGoogleSubmitting(true);

    try {
      const result = await signInWithGoogle();

      if (result.cancelled) {
        setGoogleInfo('Google sign-in canceled.');
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Google login failed.');
    } finally {
      setGoogleSubmitting(false);
    }
  }

  function handleGoToSignup() {
    clearError();
    setGoogleInfo(null);
    setPassword('');
    setScreenMode('signup');
  }

  function handleBackToSelection() {
    clearError();
    setGoogleInfo(null);
    setPassword('');
    setScreenMode('selection');
  }

  const formBusy = submitting || googleSubmitting;

  return (
    <AuthScaffold
      variant="form"
      eyebrow="Welcome back"
      title="Login"
      subtitle="Sign in to continue planning your trips."
      mode="login"
      onModeChange={setScreenMode}
      onBack={handleBackToSelection}
    >
      <GoogleButton
        label="Continue with Google"
        onPress={handleGoogleLogin}
        disabled={submitting}
        loading={googleSubmitting}
      />

      <OrDivider />

      <ErrorNotice message={authError} />
      {googleInfo ? <InfoNotice message={googleInfo} /> : null}
      <InfoNotice message={statusNote} />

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
        placeholder="Enter your password"
        secureTextEntry
        autoComplete="password"
        textContentType="password"
        returnKeyType="done"
        editable={!googleSubmitting}
      />

      <View style={styles.linkRow}>
        <Text style={styles.helperText}>Forgot password?</Text>
        <TextLink label="Create an account" onPress={handleGoToSignup} disabled={formBusy} />
      </View>

      <PrimaryButton
        label="Login"
        onPress={handleLogin}
        loading={submitting}
        disabled={googleSubmitting}
      />

      <View style={styles.footerRow}>
        <Text style={styles.footerText}>New here?</Text>
        <TextLink label="Sign up" onPress={handleGoToSignup} disabled={formBusy} />
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  helperText: {
    color: 'rgba(17, 24, 39, 0.58)',
    fontSize: 14,
    fontWeight: '700',
  },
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