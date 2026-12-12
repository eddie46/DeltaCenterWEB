import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  User as UserIcon,
  UserPlus,
} from 'lucide-react';
import {
  emailSignIn,
  emailSignUp,
  getRememberMePreference,
  googleSignIn,
  resetPosPassword,
  type PosAuthMethod,
} from '../lib/googleAuth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { User } from 'firebase/auth';

type AuthMode = 'login' | 'register' | 'reset';

interface PosAuthGateProps {
  onSignedIn: (
    user: User,
    accessToken: string | null,
    method?: PosAuthMethod
  ) => void;
  onBackHome: () => void;
}

function getFirebaseErrorCode(err: unknown): string {
  return typeof err === 'object' && err !== null && 'code' in err
    ? String((err as { code?: unknown }).code)
    : '';
}

function GoogleMark() {
  return (
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className="h-5 w-5 shrink-0"
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
      <path fill="none" d="M0 0h48v48H0z" />
    </svg>
  );
}

export function PosAuthGate({ onSignedIn, onBackHome }: PosAuthGateProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState<boolean>(getRememberMePreference);

  const [isEmailLoading, setIsEmailLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [emailProviderDisabled, setEmailProviderDisabled] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);

  const isBusy = isEmailLoading || isGoogleLoading;

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage(null);
    setSuccessMessage(null);
    setUnauthorizedHost(null);
    setEmailProviderDisabled(false);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const handleCopyDomain = async (domain: string) => {
    try {
      await navigator.clipboard.writeText(domain);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 1800);
    } catch {
      // Abaikan jika clipboard dibatasi
    }
  };

  const mapAuthError = (err: unknown, fallback: string) => {
    const code = getFirebaseErrorCode(err);
    const rawMessage = err instanceof Error ? err.message : fallback;

    if (code === 'auth/email-already-in-use') {
      setErrorMessage(
        'Email ini sudah terdaftar. Silakan masuk dengan akun Anda atau gunakan email lain.'
      );
    } else if (code === 'auth/invalid-email') {
      setErrorMessage('Format alamat email tidak valid.');
    } else if (code === 'auth/weak-password') {
      setErrorMessage('Kata sandi terlalu lemah. Gunakan minimal 6 karakter.');
    } else if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      setErrorMessage(
        'Email atau kata sandi salah. Periksa kembali atau daftar akun baru jika belum punya.'
      );
    } else if (code === 'auth/too-many-requests') {
      setErrorMessage(
        'Terlalu banyak percobaan login. Tunggu beberapa saat lalu coba lagi.'
      );
    } else if (code === 'auth/operation-not-allowed') {
      setEmailProviderDisabled(true);
      setErrorMessage(
        'Metode daftar/masuk dengan Email & Kata Sandi belum diaktifkan di Firebase Authentication.'
      );
    } else if (code === 'auth/popup-closed-by-user') {
      setErrorMessage('Jendela login Google ditutup sebelum selesai.');
    } else if (code === 'auth/popup-blocked') {
      setErrorMessage(
        'Browser memblokir jendela login Google. Izinkan pop-up untuk situs ini lalu coba lagi.'
      );
    } else if (code === 'auth/unauthorized-domain') {
      const currentHost =
        typeof window !== 'undefined' ? window.location.hostname : '';
      setUnauthorizedHost(currentHost || null);
      setErrorMessage(
        'Domain ini belum terdaftar di Authorized domains Firebase Authentication.'
      );
    } else {
      setErrorMessage(rawMessage);
    }
  };

  const handleGoogleLogin = async () => {
    setIsGoogleLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setUnauthorizedHost(null);
    setEmailProviderDisabled(false);
    try {
      const result = await googleSignIn(rememberMe, true);
      onSignedIn(result.user, result.accessToken, 'google');
    } catch (err: unknown) {
      mapAuthError(err, 'Gagal masuk dengan Google.');
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setUnauthorizedHost(null);
    setEmailProviderDisabled(false);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMessage('Masukkan alamat email yang valid.');
      return;
    }

    if (mode === 'reset') {
      setIsEmailLoading(true);
      try {
        await resetPosPassword(trimmedEmail);
        setSuccessMessage(
          `Tautan reset kata sandi telah dikirim ke ${trimmedEmail}. Periksa kotak masuk atau folder spam Anda.`
        );
      } catch (err: unknown) {
        mapAuthError(err, 'Gagal mengirim tautan reset kata sandi.');
      } finally {
        setIsEmailLoading(false);
      }
      return;
    }

    if (mode === 'register') {
      if (displayName.trim().length < 2) {
        setErrorMessage('Masukkan nama teknisi atau nama konter minimal 2 karakter.');
        return;
      }
      if (password.length < 6) {
        setErrorMessage('Kata sandi minimal 6 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('Konfirmasi kata sandi tidak cocok.');
        return;
      }

      setIsEmailLoading(true);
      try {
        const result = await emailSignUp({
          displayName,
          email: trimmedEmail,
          password,
          rememberMe,
        });
        onSignedIn(result.user, result.accessToken, 'email-signup');
      } catch (err: unknown) {
        mapAuthError(err, 'Gagal mendaftarkan akun baru.');
      } finally {
        setIsEmailLoading(false);
      }
      return;
    }

    if (!password) {
      setErrorMessage('Masukkan kata sandi Anda.');
      return;
    }

    setIsEmailLoading(true);
    try {
      const result = await emailSignIn({
        email: trimmedEmail,
        password,
        rememberMe,
      });
      onSignedIn(result.user, result.accessToken, 'email-login');
    } catch (err: unknown) {
      mapAuthError(err, 'Gagal masuk dengan email dan kata sandi.');
    } finally {
      setIsEmailLoading(false);
    }
  };

  const headerTitle =
    mode === 'register'
      ? 'Daftar Akun POS Teknisi'
      : mode === 'reset'
        ? 'Reset Kata Sandi'
        : 'Masuk ke POS Teknisi';

  const headerDescription =
    mode === 'register'
      ? 'Buat akun baru untuk mulai mencatat servis, kasir, dan stok barang di POS Teknisi.'
      : mode === 'reset'
        ? 'Masukkan email akun POS Anda untuk menerima tautan pengaturan ulang kata sandi.'
        : 'Masuk dengan email atau akun Google untuk mengakses kasir, penerimaan barang, dan sinkronisasi Google Sheets.';

  return (
    <div className="mx-auto mt-4 max-w-md sm:mt-6">
      <button
        type="button"
        onClick={onBackHome}
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Kembali ke Beranda</span>
      </button>

      <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 dark:border-zinc-800 dark:bg-[#111114]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-[#FAFAFA] text-zinc-900 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100">
            {mode === 'register' ? (
              <UserPlus className="h-5 w-5" aria-hidden="true" />
            ) : mode === 'reset' ? (
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Lock className="h-5 w-5" aria-hidden="true" />
            )}
          </div>

          {mode !== 'reset' && (
            <div
              role="tablist"
              aria-label="Pilih mode autentikasi POS"
              className="grid grid-cols-2 rounded-xl border border-zinc-200 bg-[#FAFAFA] p-1 dark:border-zinc-800 dark:bg-[#09090B]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  mode === 'login'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  mode === 'register'
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-zinc-800 dark:text-zinc-50'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                Daftar Akun
              </button>
            </div>
          )}
        </div>

        <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          {headerTitle}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          {headerDescription}
        </p>

        {/* Form Email & Kata Sandi */}
        <form onSubmit={handleEmailSubmit} className="mt-6 space-y-4" noValidate>
          {mode === 'register' && (
            <div>
              <label
                htmlFor="pos-auth-name"
                className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Nama Teknisi / Konter
              </label>
              <div className="relative">
                <UserIcon
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
                  aria-hidden="true"
                />
                <input
                  id="pos-auth-name"
                  type="text"
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={isBusy}
                  placeholder="Contoh: Budi — Delta Service"
                  className="min-h-11 w-full rounded-xl border border-zinc-200 bg-[#FAFAFA] py-2.5 pr-3.5 pl-10 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-500 dark:focus:bg-[#111114]"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="pos-auth-email"
              className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
            >
              Email
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                id="pos-auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isBusy}
                placeholder="nama@email.com"
                className="min-h-11 w-full rounded-xl border border-zinc-200 bg-[#FAFAFA] py-2.5 pr-3.5 pl-10 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-500 dark:focus:bg-[#111114]"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="pos-auth-password"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  Kata Sandi
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-xs font-medium text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                  >
                    Lupa kata sandi?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
                  aria-hidden="true"
                />
                <input
                  id="pos-auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={
                    mode === 'register' ? 'new-password' : 'current-password'
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isBusy}
                  placeholder={
                    mode === 'register'
                      ? 'Minimal 6 karakter'
                      : 'Masukkan kata sandi'
                  }
                  className="min-h-11 w-full rounded-xl border border-zinc-200 bg-[#FAFAFA] py-2.5 pr-11 pl-10 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-500 dark:focus:bg-[#111114]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'
                  }
                  className="absolute top-1/2 right-2.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label
                htmlFor="pos-auth-confirm-password"
                className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Konfirmasi Kata Sandi
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
                  aria-hidden="true"
                />
                <input
                  id="pos-auth-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isBusy}
                  placeholder="Ulangi kata sandi"
                  className="min-h-11 w-full rounded-xl border border-zinc-200 bg-[#FAFAFA] py-2.5 pr-11 pl-10 text-sm text-zinc-950 placeholder:text-zinc-400 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-blue-500 dark:focus:bg-[#111114]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={
                    showConfirmPassword
                      ? 'Sembunyikan konfirmasi kata sandi'
                      : 'Lihat konfirmasi kata sandi'
                  }
                  className="absolute top-1/2 right-2.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          )}

          {mode !== 'reset' && (
            <label className="flex cursor-pointer items-start gap-2.5 pt-0.5 select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                disabled={isBusy}
                className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-2 focus:ring-blue-600/30 dark:border-zinc-700 dark:bg-zinc-900"
              />
              <span className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Ingat saya
                </strong>{' '}
                —{' '}
                {rememberMe
                  ? 'tetap masuk di browser ini saat halaman dibuka kembali.'
                  : 'hanya aktif selama tab browser ini terbuka.'}
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={isBusy}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 active:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {isEmailLoading && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>
              {isEmailLoading
                ? mode === 'register'
                  ? 'Mendaftarkan akun...'
                  : mode === 'reset'
                    ? 'Mengirim tautan...'
                    : 'Memproses login...'
                : mode === 'register'
                  ? 'Daftar & Masuk POS'
                  : mode === 'reset'
                    ? 'Kirim Tautan Reset'
                    : 'Masuk ke POS'}
            </span>
          </button>
        </form>

        {mode === 'reset' ? (
          <button
            type="button"
            onClick={() => switchMode('login')}
            className="mt-4 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kembali ke halaman Masuk</span>
          </button>
        ) : (
          <>
            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                atau
              </span>
              <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
            </div>

            {/* Official Google Sign-In Styled Button */}
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={isBusy}
              className="flex min-h-11 w-full items-center justify-center gap-3 rounded-xl border border-[#DADCE0] bg-white px-4 py-2.5 text-sm font-medium text-[#1F1F1F] transition-colors hover:bg-[#F8F9FA] active:bg-[#F1F3F4] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-700 dark:bg-[#18181B] dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              {isGoogleLoading ? (
                <Loader2
                  className="h-5 w-5 animate-spin text-blue-600 dark:text-blue-400"
                  aria-hidden="true"
                />
              ) : (
                <GoogleMark />
              )}
              <span>
                {isGoogleLoading
                  ? 'Menghubungkan ke Google...'
                  : mode === 'register'
                    ? 'Daftar Cepat dengan Google'
                    : 'Masuk dengan Google'}
              </span>
            </button>

            <p className="mt-5 text-center text-xs text-zinc-600 dark:text-zinc-400">
              {mode === 'login' ? (
                <>
                  Belum punya akun POS?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="font-semibold text-blue-600 transition-colors hover:text-blue-700 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                  >
                    Daftar sekarang
                  </button>
                </>
              ) : (
                <>
                  Sudah punya akun POS?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="font-semibold text-blue-600 transition-colors hover:text-blue-700 hover:underline dark:text-blue-400 dark:hover:text-blue-300"
                  >
                    Masuk di sini
                  </button>
                </>
              )}
            </p>
          </>
        )}

        {successMessage && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{successMessage}</p>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 space-y-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-relaxed text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            <p>{errorMessage}</p>

            {emailProviderDisabled && (
              <p className="border-t border-red-200/80 pt-2 text-[11px] dark:border-red-900/60">
                Aktifkan metode{' '}
                <strong className="font-semibold">Email/Password</strong> di{' '}
                <strong className="font-semibold">
                  Firebase Console ({firebaseConfig.projectId}) → Authentication → Sign-in method
                </strong>
                .
              </p>
            )}

            {unauthorizedHost && (
              <div className="space-y-1.5 border-t border-red-200/80 pt-2 dark:border-red-900/60">
                <p className="text-[11px]">
                  Tambahkan domain berikut di{' '}
                  <strong className="font-semibold">
                    Firebase Console ({firebaseConfig.projectId}) → Authentication → Settings → Authorized domains
                  </strong>
                  :
                </p>
                <div className="flex items-center justify-between gap-2 rounded-md border border-red-200 bg-white px-2.5 py-1.5 dark:border-red-900/70 dark:bg-[#09090B]">
                  <code className="truncate font-mono text-[11px] text-zinc-900 dark:text-zinc-100">
                    {unauthorizedHost}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopyDomain(unauthorizedHost)}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-zinc-200 px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-700 hover:border-blue-600 hover:text-blue-600 dark:border-zinc-700 dark:text-zinc-200"
                  >
                    {copiedDomain ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-500" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
