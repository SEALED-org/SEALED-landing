import { initializeApp } from 'firebase/app';
import { getFirestore, doc, onSnapshot, setDoc, updateDoc, increment, getDoc, getDocFromServer, serverTimestamp } from 'firebase/firestore';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Error Handling
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Test Connection
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
testConnection();

// Waitlist Service
const BASE_COUNT = 102;

export function subscribeToWaitlistCount(callback: (count: number) => void) {
  const statsDoc = doc(db, 'stats', 'global');
  return onSnapshot(statsDoc, (snapshot) => {
    if (snapshot.exists()) {
      callback(BASE_COUNT + (snapshot.data().count || 0));
    } else {
      // Initialize if doesn't exist
      setDoc(statsDoc, { count: 0 }).catch(err => handleFirestoreError(err, OperationType.WRITE, 'stats/global'));
      callback(BASE_COUNT);
    }
  }, (error) => {
    handleFirestoreError(error, OperationType.GET, 'stats/global');
  });
}

export async function joinWaitlist(email: string) {
  const waitlistRef = doc(db, 'waitlist', email);
  const statsRef = doc(db, 'stats', 'global');

  try {
    // Check if already exists to avoid double counting
    const existing = await getDoc(waitlistRef);
    if (existing.exists()) return;

    await setDoc(waitlistRef, {
      email,
      createdAt: serverTimestamp()
    });

    await updateDoc(statsRef, {
      count: increment(1)
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'waitlist');
  }
}
