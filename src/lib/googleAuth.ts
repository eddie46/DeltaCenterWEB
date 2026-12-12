import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/spreadsheets'] as const;

const REMEMBER_PREF_KEY = 'delta_pos_remember_me';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// In-memory only: NEVER persist OAuth access tokens to localStorage or sessionStorage.
let cachedAccessToken: string | null = null;
let isSigningIn = false;

function createGoogleProvider(forceConsent: boolean): GoogleAuthProvider {
  const googleProvider = new GoogleAuthProvider();
  SCOPES.forEach((scope) => googleProvider.addScope(scope));
  googleProvider.setCustomParameters({
    include_granted_scopes: 'true',
    prompt: forceConsent ? 'consent select_account' : 'select_account',
  });
  return googleProvider;
}

export function getRememberMePreference(): boolean {
  try {
    const saved = localStorage.getItem(REMEMBER_PREF_KEY);
    return saved === null ? true : saved === '1';
  } catch {
    return true;
  }
}

export function setRememberMePreference(remember: boolean): void {
  try {
    localStorage.setItem(REMEMBER_PREF_KEY, remember ? '1' : '0');
  } catch {
    // Abaikan jika storage dibatasi
  }
}

export function initPosAuth(
  onAuthChange: (user: User | null, accessToken: string | null) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
      onAuthChange(null, null);
      return;
    }

    if (!isSigningIn) {
      onAuthChange(user, cachedAccessToken);
    }
  });
}

export async function googleSignIn(
  rememberMe: boolean,
  forceConsent = false
): Promise<{ user: User; accessToken: string }> {
  setRememberMePreference(rememberMe);
  isSigningIn = true;
  try {
    await setPersistence(
      auth,
      rememberMe ? browserLocalPersistence : browserSessionPersistence
    );

    const googleProvider = createGoogleProvider(forceConsent);
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);

    if (!credential?.accessToken) {
      throw new Error(
        'Izin akses Google Sheets tidak diterima. Pastikan Anda mencentang izin Google Sheets saat login.'
      );
    }

    cachedAccessToken = credential.accessToken;
    return {
      user: result.user,
      accessToken: cachedAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearAccessToken(): void {
  cachedAccessToken = null;
}

export async function logoutPos(): Promise<void> {
  cachedAccessToken = null;
  await auth.signOut();
}
