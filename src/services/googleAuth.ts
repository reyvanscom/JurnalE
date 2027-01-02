import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
] as const;

export interface GoogleAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  photoURL: string;
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const firestoreDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: 'select_account',
});

let isSigningIn = false;
// Access token hanya disimpan di memori (tidak pernah di localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

function toGoogleAuthUser(user: User): GoogleAuthUser {
  return {
    uid: user.uid,
    email: String(user.email || '').trim().toLowerCase(),
    emailVerified: Boolean(user.emailVerified),
    displayName: String(user.displayName || '').trim(),
    photoURL: String(user.photoURL || '').trim(),
  };
}

export function initGoogleAuth(handlers: {
  onAuthSuccess: (user: GoogleAuthUser, accessToken: string) => void;
  onNeedsToken: (user: GoogleAuthUser) => void;
  onSignedOut: () => void;
}): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      const mapped = toGoogleAuthUser(user);
      if (cachedAccessToken) {
        handlers.onAuthSuccess(mapped, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        handlers.onNeedsToken(mapped);
      }
    } else {
      cachedAccessToken = null;
      handlers.onSignedOut();
    }
  });
}

export async function googleSignIn(): Promise<{
  user: GoogleAuthUser;
  accessToken: string;
}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Token akses Google Drive & Sheets tidak diterima. Silakan coba masuk kembali dan pastikan izin dicentang.'
      );
    }
    cachedAccessToken = credential.accessToken;
    return {
      user: toGoogleAuthUser(result.user),
      accessToken: cachedAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearInMemoryAccessToken(): void {
  cachedAccessToken = null;
}

export async function googleLogout(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
}
