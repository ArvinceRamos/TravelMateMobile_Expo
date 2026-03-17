import {
  addDoc,
  collection,
  getDocs,
  limit,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../../config/firebase';

const DEV_COLLECTION_PATH = ['debug', 'mobileConnectivity', 'checks'] as const;

function getDevChecksCollection() {
  return collection(db, ...DEV_COLLECTION_PATH);
}

export async function testFirestoreRead() {
  const snapshot = await getDocs(query(getDevChecksCollection(), limit(1)));

  return {
    ok: true,
    empty: snapshot.empty,
    count: snapshot.size,
  } as const;
}

export async function testFirestoreWrite() {
  const isDevBuild = process.env.NODE_ENV !== 'production';

  if (!isDevBuild) {
    throw new Error('Firestore dev write is disabled outside Expo development mode.');
  }

  const docRef = await addDoc(getDevChecksCollection(), {
    source: 'expo-mobile',
    scope: 'phase-2b',
    platform: 'react-native',
    createdAt: serverTimestamp(),
  });

  return {
    ok: true,
    id: docRef.id,
    path: `debug/mobileConnectivity/checks/${docRef.id}`,
  } as const;
}

export function getFirestoreDevPath() {
  return 'debug/mobileConnectivity/checks/{autoId}';
}