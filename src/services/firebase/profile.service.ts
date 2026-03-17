import { EmailAuthProvider, reauthenticateWithCredential, updatePassword, updateProfile, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, storage } from '../../config/firebase';
import {
  buildProfileSummary,
  createEmptyTravelProfileDraft,
  parseCsvInput,
  toArrayText,
  type TravelProfileDraft,
} from '../../features/settings/utils/profileSummary';

function safeName(user: User | null | undefined) {
  return String(user?.displayName || '').trim();
}

export function userHasPasswordProvider(user: User | null | undefined): boolean {
  const providers = Array.isArray(user?.providerData) ? user.providerData : [];
  return providers.some((entry) => entry?.providerId === 'password');
}

export async function loadUserProfile(uid: string, authUser: User | null): Promise<TravelProfileDraft> {
  const empty = createEmptyTravelProfileDraft();
  const snapshot = await getDoc(doc(db, 'users', uid));
  const data = snapshot.exists() ? snapshot.data() : {};
  const travelProfile = data?.travelProfile && typeof data.travelProfile === 'object' ? data.travelProfile : {};

  return {
    ...empty,
    displayName: safeName(authUser) || String(data?.displayName || '').trim(),
    email: String(authUser?.email || data?.email || '').trim(),
    homeBase: String(data?.homeBase || '').trim(),
    bio: String(data?.bio || '').trim(),
    travelPreferences: toArrayText((travelProfile as { travelPreferences?: unknown }).travelPreferences || data?.travelPreferences),
    interests: toArrayText((travelProfile as { interests?: unknown }).interests || data?.interests),
    travelStyle: String((travelProfile as { travelStyle?: unknown }).travelStyle || data?.travelStyle || '').trim(),
    budgetStyle: String((travelProfile as { budgetStyle?: unknown }).budgetStyle || data?.budgetStyle || '').trim(),
    personalTravelNotes: String(
      (travelProfile as { personalTravelNotes?: unknown }).personalTravelNotes || data?.personalTravelNotes || '',
    ).trim(),
    photoURL: String(data?.photoURL || authUser?.photoURL || '').trim(),
    photoPath: String(data?.photoPath || '').trim(),
    aiProfileContext: String(data?.aiProfileContext || (travelProfile as { summary?: unknown }).summary || '').trim(),
  };
}

export async function saveUserProfile(uid: string, authUser: User, draft: TravelProfileDraft): Promise<TravelProfileDraft> {
  const displayName = String(draft.displayName || '').trim();
  if (!displayName) {
    throw new Error('Please enter a display name.');
  }

  const nextSummary = buildProfileSummary(draft);
  const nextPhotoUrl = String(draft.photoURL || auth.currentUser?.photoURL || '').trim() || null;
  const nextPhotoPath = String(draft.photoPath || '').trim() || null;

  if (displayName !== safeName(auth.currentUser)) {
    await updateProfile(authUser, { displayName });
  }

  await setDoc(
    doc(db, 'users', uid),
    {
      displayName,
      email: authUser.email || String(draft.email || '').trim() || null,
      bio: String(draft.bio || '').trim(),
      homeBase: String(draft.homeBase || '').trim(),
      photoURL: nextPhotoUrl,
      photoPath: nextPhotoPath,
      travelProfile: {
        travelPreferences: parseCsvInput(draft.travelPreferences),
        interests: parseCsvInput(draft.interests),
        travelStyle: String(draft.travelStyle || '').trim(),
        budgetStyle: String(draft.budgetStyle || '').trim(),
        personalTravelNotes: String(draft.personalTravelNotes || '').trim(),
        summary: nextSummary || null,
      },
      aiProfileContext: nextSummary || null,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  return {
    ...draft,
    displayName,
    email: String(authUser.email || draft.email || '').trim(),
    photoURL: nextPhotoUrl || '',
    photoPath: nextPhotoPath || '',
    aiProfileContext: nextSummary,
  };
}

export async function uploadUserProfilePhoto(input: {
  uid: string;
  imageUri: string;
  previousPhotoPath?: string | null;
}): Promise<{ photoURL: string; photoPath: string }> {
  const imageUri = String(input.imageUri || '').trim();
  if (!imageUri) {
    throw new Error('Please choose a photo first.');
  }

  const response = await fetch(imageUri);
  const blob = await response.blob();
  const nextPath = `users/${input.uid}/profile/profile_${Date.now()}.jpg`;
  const storageRef = ref(storage, nextPath);

  await uploadBytes(storageRef, blob, {
    contentType: 'image/jpeg',
  });

  const photoURL = await getDownloadURL(storageRef);

  if (auth.currentUser) {
    await updateProfile(auth.currentUser, { photoURL });
  }

  await setDoc(
    doc(db, 'users', input.uid),
    {
      photoURL,
      photoPath: nextPath,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );

  const previousPath = String(input.previousPhotoPath || '').trim();
  if (previousPath && previousPath !== nextPath) {
    deleteObject(ref(storage, previousPath)).catch(() => undefined);
  }

  return {
    photoURL,
    photoPath: nextPath,
  };
}

export async function changeCurrentUserPassword(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}) {
  const user = auth.currentUser;

  if (!user) {
    throw new Error('You need to be signed in to change your password.');
  }

  if (!user.email) {
    throw new Error('This account does not have an email address for password login.');
  }

  if (!userHasPasswordProvider(user)) {
    throw new Error('This account does not use password sign-in.');
  }

  const currentPassword = String(input.currentPassword || '');
  const newPassword = String(input.newPassword || '');
  const confirmPassword = String(input.confirmPassword || '');

  if (!currentPassword) {
    throw new Error('Please enter your current password.');
  }

  if (newPassword.length < 6) {
    throw new Error('Use at least 6 characters for the new password.');
  }

  if (newPassword !== confirmPassword) {
    throw new Error('New passwords do not match.');
  }

  if (newPassword === currentPassword) {
    throw new Error('Choose a different new password.');
  }

  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
}