import {
  createUserWithEmailAndPassword,
  fetchSignInMethodsForEmail,
  getAdditionalUserInfo,
  GoogleAuthProvider,
  reload,
  sendEmailVerification,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { auth, db } from '../../../config/firebase';
import { env } from '../../../config/env';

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

let googleConfigured = false;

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

function buildProfilePayload(
  user: User,
  options: {
    provider: string;
    isNewUser: boolean;
    verificationRequired?: boolean;
  },
) {
  const providers = Array.isArray(user?.providerData)
    ? user.providerData.map((item) => item?.providerId).filter(Boolean)
    : [];

  return {
    uid: user.uid,
    displayName: user.displayName || '',
    email: user.email || null,
    photoURL: user.photoURL || null,
    providers,
    lastLoginAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    account: {
      primaryProvider: options.provider || providers[0] || null,
      emailVerified: !!user.emailVerified,
      emailVerificationRequired: !!options.verificationRequired,
      lastSignInMethod: options.provider || providers[0] || null,
    },
    ...(options.isNewUser
      ? {
          createdAt: serverTimestamp(),
        }
      : {}),
  };
}

async function ensureUserProfileDocument(
  user: User,
  options: {
    provider: string;
    isNewUser: boolean;
    verificationRequired?: boolean;
  },
) {
  if (!user?.uid) return;

  const profileRef = doc(db, 'users', user.uid);
  const existingSnap = await getDoc(profileRef);

  const payload = buildProfilePayload(user, {
    provider: options.provider,
    isNewUser: options.isNewUser || !existingSnap.exists(),
    verificationRequired: options.verificationRequired,
  });

  await setDoc(profileRef, payload, { merge: true });
}

function ensureGoogleConfigured() {
  if (googleConfigured) return;

  const webClientId = String(env.googleWebClientId || '').trim();
  console.log('>>> GOOGLE_WEB_CLIENT_ID:', webClientId);
  if (!webClientId) {
    throw new Error(
      'Google sign-in is not configured yet. Missing EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID.',
    );
  }

  GoogleSignin.configure({
    webClientId,
    scopes: ['email', 'profile'],
    offlineAccess: false,
  });

  googleConfigured = true;
}

function friendlyAuthError(err: unknown) {
  const googleError = isErrorWithCode(err) ? err : null;

  if (googleError?.code === statusCodes.IN_PROGRESS) {
    return 'Google sign-in is already in progress.';
  }

  if (googleError?.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
    return 'Google Play Services is missing, disabled, or outdated on this device.';
  }

  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code ?? '')
      : '';

  if (code === 'tm/email-not-verified') return 'Verify your email first. Check spam.';
  if (code === 'auth/email-already-in-use') return 'That email is already in use. Try logging in instead.';
  if (code === 'auth/invalid-email') return 'Please enter a valid email address.';
  if (code === 'auth/weak-password') return 'Password is too weak. Use at least 6 characters.';
  if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') return 'Incorrect email or password.';
  if (code === 'auth/user-not-found') return 'No account found for that email.';
  if (code === 'auth/network-request-failed') return 'Network error. Please check your connection and try again.';
  if (code === 'auth/too-many-requests') return 'Too many attempts. Please wait a bit and try again.';
  if (code === 'auth/account-exists-with-different-credential') {
    return 'This email already uses a different sign-in method. Log in with that method first, then connect Google later.';
  }
  if (code === 'auth/credential-already-in-use') {
    return 'This Google account is already linked to another TravelMate account.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google sign-in is not enabled in Firebase Authentication yet.';
  }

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

export async function signInWithGoogle() {
  try {
    ensureGoogleConfigured();
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

    console.log('>>> About to call GoogleSignin.signIn()');
    const response = await GoogleSignin.signIn({});
    console.log('>>> GoogleSignin.signIn() response:', JSON.stringify(response));

    if (!isSuccessResponse(response)) {
      return {
        cancelled: true,
        isNewUser: false,
        user: null,
      };
    }

    const idToken = response.data.idToken;
    if (!idToken) {
      throw new Error(
        'Google sign-in did not return an ID token. Check your Google web client ID setup.',
      );
    }

    const credential = GoogleAuthProvider.credential(idToken);
    const result = await signInWithCredential(auth, credential);
    const info = getAdditionalUserInfo(result);

    await ensureUserProfileDocument(result.user, {
      provider: 'google.com',
      isNewUser: !!info?.isNewUser,
      verificationRequired: false,
    });

    return {
      cancelled: false,
      isNewUser: !!info?.isNewUser,
      user: result.user,
    };
  } catch (error) {
    console.log('>>> Google Sign-In FULL error:', JSON.stringify(error, Object.getOwnPropertyNames(error)));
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