const fallbackEnv = {
  appName: 'TravelMate AI',
  apiBaseUrl: 'https://asia-southeast1-travelmateai-5a3a8.cloudfunctions.net/api',
  firebaseApiKey: 'AIzaSyAYt_JDWDsEsvGbi7L0aCMg_JCjtxjdyzU',
  firebaseAuthDomain: 'travelmateai-5a3a8.firebaseapp.com',
  firebaseProjectId: 'travelmateai-5a3a8',
  firebaseStorageBucket: 'travelmateai-5a3a8.firebasestorage.app',
  firebaseMessagingSenderId: '454306252138',
  firebaseAppId: '1:454306252138:web:3ca625095ae8f36b1bd113',
  googleMapsApiKey: '',
  googleWebClientId: '',
} as const;

function readEnvValue(value: string | undefined, fallback = '') {
  const normalized = String(value || '').trim();
  return normalized || fallback;
}

export const env = {
  appName: readEnvValue(process.env.EXPO_PUBLIC_APP_NAME, fallbackEnv.appName),
  apiBaseUrl: readEnvValue(process.env.EXPO_PUBLIC_API_BASE_URL, fallbackEnv.apiBaseUrl),
  firebaseApiKey: readEnvValue(process.env.EXPO_PUBLIC_FIREBASE_API_KEY, fallbackEnv.firebaseApiKey),
  firebaseAuthDomain: readEnvValue(
    process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    fallbackEnv.firebaseAuthDomain,
  ),
  firebaseProjectId: readEnvValue(
    process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    fallbackEnv.firebaseProjectId,
  ),
  firebaseStorageBucket: readEnvValue(
    process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
    fallbackEnv.firebaseStorageBucket,
  ),
  firebaseMessagingSenderId: readEnvValue(
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    fallbackEnv.firebaseMessagingSenderId,
  ),
  firebaseAppId: readEnvValue(process.env.EXPO_PUBLIC_FIREBASE_APP_ID, fallbackEnv.firebaseAppId),
  googleMapsApiKey: readEnvValue(process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY, fallbackEnv.googleMapsApiKey),
  googleWebClientId: readEnvValue(
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    fallbackEnv.googleWebClientId,
  ),
} as const;

export function getMissingFirebaseEnvKeys() {
  const checks = [
    ['EXPO_PUBLIC_FIREBASE_API_KEY', env.firebaseApiKey],
    ['EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN', env.firebaseAuthDomain],
    ['EXPO_PUBLIC_FIREBASE_PROJECT_ID', env.firebaseProjectId],
    ['EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET', env.firebaseStorageBucket],
    ['EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID', env.firebaseMessagingSenderId],
    ['EXPO_PUBLIC_FIREBASE_APP_ID', env.firebaseAppId],
  ] as const;

  return checks.filter(([, value]) => !value).map(([key]) => key);
}

export function assertRequiredEnv() {
  const missing = getMissingFirebaseEnvKeys();

  if (missing.length) {
    throw new Error(
      `Missing Expo Firebase env values: ${missing.join(', ')}. Create a .env file from .env.example, then restart Expo.`,
    );
  }

  if (!env.apiBaseUrl) {
    throw new Error('Missing EXPO_PUBLIC_API_BASE_URL. Create a .env file from .env.example, then restart Expo.');
  }
}