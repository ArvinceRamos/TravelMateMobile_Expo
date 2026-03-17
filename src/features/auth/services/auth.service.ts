import {
  createUserWithEmailAndPassword,
  fetchSignInMethodsForEmail,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth } from '../../../config/firebase';

const OBVIOUS_FAKE_LOCAL_PARTS = new Set([
  'test',
  'testing',
  'tester',
  'sample',
  'demo',
  'fake',
  'asdf',
  'qwerty',
  'admin',
  'user',
  'temp',
  'temporary',
  'trial',
  'guest',
]);

function normalizeEmail(email: string) {
  return String(email || '').trim().toLowerCase();
}

function getLocalPart(email: string) {
  const normalized = normalizeEmail(email);
  const atIndex = normalized.indexOf('@');
  if (atIndex <= 0) return '';
  return normalized.slice(0, atIndex);
}

function looksObviouslyFakeEmail(email: string) {
  const localPart = getLocalPart(email);
  if (!localPart) return false;

  if (OBVIOUS_FAKE_LOCAL_PARTS.has(localPart)) return true;
  if (/^(test|fake|demo|sample|asdf|qwerty|admin|user)[._-]?\d{0,4}$/.test(localPart)) {
    return true;
  }

  return false;
}

function hasPasswordProvider(user: User) {
  const providers = Array.isArray(user?.providerData) ? user.providerData : [];
  return providers.some((item) => item?.providerId === 'password');
}

function friendlyAuthError(err: unknown) {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code?: string }).code || '') : '';

  if (code === 'tm/email-not-verified') return 'Verify your email first. Check spam.';
  if (code === 'auth/email-already-in-use') return 'That email is already in use. Try logging in instead.';
  if (code === 'auth/invalid-email') return 'Please enter a valid email address.';
  if (code === 'auth/weak-password') return 'Password is too weak. Use at least 6 characters.';
  if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') return 'Incorrect email or password.';
  if (code === 'auth/user-not-found') return 'No account found for that email.';
  if (code === 'auth/network-request-failed') return 'Network error. Please check your connection and try again.';
  if (code === 'auth/too-many-requests') return 'Too many attempts. Please wait a bit and try again.';

  if (err instanceof Error && err.message) {
    return err.message;
  }

  return 'Authentication failed.';
}

export async function validateSignupEmailLegitimacy(email: string) {
  const normalized = normalizeEmail(email);

  if (!normalized) {
    return { ok: false, message: 'Please enter your email.' };
  }

  if (looksObviouslyFakeEmail(normalized)) {
    return {
      ok: false,
      message: 'Please use your real email address. Obvious placeholder emails are not allowed.',
    };
  }

  return { ok: true, message: '' };
}

export async function signupWithEmail(input: {
  name: string;
  email: string;
  password: string;
}) {
  const normalizedEmail = normalizeEmail(input.email);
  const legitimacy = await validateSignupEmailLegitimacy(normalizedEmail);

  if (!legitimacy.ok) {
    throw new Error(legitimacy.message);
  }

  try {
    const existingMethods = await fetchSignInMethodsForEmail(auth, normalizedEmail);
    if (existingMethods.length > 0) {
      throw new Error('That email is already in use. Try logging in instead.');
    }

    const result = await createUserWithEmailAndPassword(auth, normalizedEmail, input.password);

    if (input.name.trim()) {
      await updateProfile(result.user, { displayName: input.name.trim() });
    }

    await sendEmailVerification(result.user);
    await reload(result.user);

    return {
      user: result.user,
      message: 'Verify your email to continue. Check inbox or spam.',
    };
  } catch (error) {
    throw new Error(friendlyAuthError(error));
  }
}

export async function loginWithEmail(input: { email: string; password: string }) {
  try {
    const result = await signInWithEmailAndPassword(auth, normalizeEmail(input.email), input.password);
    await reload(result.user);

    if (hasPasswordProvider(result.user) && !result.user.emailVerified) {
      const error = new Error('Verify your email first. Check spam.');
      (error as Error & { code?: string }).code = 'tm/email-not-verified';
      throw error;
    }

    return {
      user: result.user,
    };
  } catch (error) {
    throw new Error(friendlyAuthError(error));
  }
}

export async function resendCurrentUserVerificationEmail() {
  const user = auth.currentUser;

  if (!user) {
    throw new Error('No pending account found for verification.');
  }

  await reload(user);

  if (user.emailVerified) {
    return {
      alreadyVerified: true,
      message: 'Email already verified. You can continue now.',
    };
  }

  try {
    await sendEmailVerification(user);
    return {
      alreadyVerified: false,
      message: 'Verification email sent again. Check inbox or spam.',
    };
  } catch (error) {
    throw new Error(friendlyAuthError(error));
  }
}

export async function refreshCurrentUserVerification() {
  const user = auth.currentUser;

  if (!user) {
    throw new Error('No pending account found for verification.');
  }

  try {
    await reload(user);

    return {
      verified: !!auth.currentUser?.emailVerified,
      user: auth.currentUser,
    };
  } catch (error) {
    throw new Error(friendlyAuthError(error));
  }
}

export async function logout() {
  try {
    await signOut(auth);
  } catch (error) {
    throw new Error(friendlyAuthError(error));
  }
}