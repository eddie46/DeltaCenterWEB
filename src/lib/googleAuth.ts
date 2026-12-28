import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

export type PosAuthMethod = 'google' | 'email-login' | 'email-signup';

const REMEMBER_PREF_KEY = 'delta_pos_remember_me';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// In-memory only: NEVER persist OAuth access tokens to localStorage or sessionStorage.
let cachedAccessToken: string | null = null;
let isSigningIn = false;

function createGoogleProvider(
  forceConsent: boolean,
  loginHint?: string
): GoogleAuthProvider {
  const googleProvider = new GoogleAuthProvider();
  SCOPES.forEach((scope) => googleProvider.addScope(scope));
  const params: Record<string, string> = {
    include_granted_scopes: 'true',
    prompt: forceConsent ? 'consent select_account' : 'select_account',
  };
  if (loginHint) {
    params.login_hint = loginHint;
  }
  googleProvider.setCustomParameters(params);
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
  forceConsent = false,
  loginHint?: string,
  options?: { requireAccessToken?: boolean }
): Promise<{ user: User; accessToken: string | null }> {
  const requireAccessToken = options?.requireAccessToken ?? true;
  setRememberMePreference(rememberMe);
  isSigningIn = true;
  try {
    await setPersistence(
      auth,
      rememberMe ? browserLocalPersistence : browserSessionPersistence
    );

    const googleProvider = createGoogleProvider(forceConsent, loginHint);
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);

    if (!credential?.accessToken && requireAccessToken) {
      throw new Error(
        'Izin akses file Google Drive untuk aplikasi tidak diterima. Pastikan Anda mencentang izin tersebut saat login Google.'
      );
    }

    cachedAccessToken = credential?.accessToken ?? null;
    return {
      user: result.user,
      accessToken: cachedAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
}

export async function emailSignUp(params: {
  displayName: string;
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<{ user: User; accessToken: null }> {
  setRememberMePreference(params.rememberMe);
  isSigningIn = true;
  try {
    await setPersistence(
      auth,
      params.rememberMe ? browserLocalPersistence : browserSessionPersistence
    );

    const result = await createUserWithEmailAndPassword(
      auth,
      params.email.trim(),
      params.password
    );

    const cleanName = params.displayName.trim();
    if (cleanName) {
      await updateProfile(result.user, { displayName: cleanName });
    }

    cachedAccessToken = null;
    return {
      user: auth.currentUser ?? result.user,
      accessToken: null,
    };
  } finally {
    isSigningIn = false;
  }
}

export async function emailSignIn(params: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<{ user: User; accessToken: null }> {
  setRememberMePreference(params.rememberMe);
  isSigningIn = true;
  try {
    await setPersistence(
      auth,
      params.rememberMe ? browserLocalPersistence : browserSessionPersistence
    );

    const result = await signInWithEmailAndPassword(
      auth,
      params.email.trim(),
      params.password
    );

    cachedAccessToken = null;
    return {
      user: result.user,
      accessToken: null,
    };
  } finally {
    isSigningIn = false;
  }
}

export async function resetPosPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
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
