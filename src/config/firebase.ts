import { initializeApp, getApp, getApps } from 'firebase/app';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getAuth, initializeAuth, type Auth, type Persistence } from 'firebase/auth';
import { env, assertRequiredEnv } from './env';

assertRequiredEnv();

const firebaseConfig = {
  apiKey: env.firebaseApiKey,
  authDomain: env.firebaseAuthDomain,
  projectId: env.firebaseProjectId,
  storageBucket: env.firebaseStorageBucket,
  messagingSenderId: env.firebaseMessagingSenderId,
  appId: env.firebaseAppId,
};

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

type AuthModuleWithReactNativePersistence = typeof import('firebase/auth') & {
  getReactNativePersistence?: (storage: typeof AsyncStorage) => Persistence;
};

function createAuthInstance(): Auth {
  const authModule = require('firebase/auth') as AuthModuleWithReactNativePersistence;
  const getReactNativePersistence = authModule.getReactNativePersistence;

  if (typeof getReactNativePersistence === 'function') {
    try {
      return initializeAuth(app, {
        persistence: getReactNativePersistence(AsyncStorage),
      });
    } catch {
      return getAuth(app);
    }
  }

  return getAuth(app);
}

export const auth = createAuthInstance();
export const db = getFirestore(app);
export const storage = getStorage(app);

export { firebaseConfig };