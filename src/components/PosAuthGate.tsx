import { useState } from 'react';
import { ArrowLeft, Lock, Loader2 } from 'lucide-react';
import { getRememberMePreference, googleSignIn } from '../lib/googleAuth';
import type { User } from 'firebase/auth';

interface PosAuthGateProps {
  onSignedIn: (user: User, accessToken: string) => void;
  onBackHome: () => void;
}

export function PosAuthGate({ onSignedIn, onBackHome }: PosAuthGateProps) {
  const [rememberMe, setRememberMe] = useState<boolean>(getRememberMePreference);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const result = await googleSignIn(rememberMe, true);
      onSignedIn(result.user, result.accessToken);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const rawMessage =
        err instanceof Error ? err.message : 'Gagal masuk dengan Google.';

      if (code === 'auth/popup-closed-by-user') {
        setErrorMessage('Jendela login Google ditutup sebelum selesai.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMessage(
          'Browser memblokir jendela login Google. Izinkan pop-up untuk situs ini lalu coba lagi.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMessage(
          'Domain ini belum terdaftar di Authorized domains Firebase Authentication.'
        );
      } else {
        setErrorMessage(rawMessage);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="mx-auto mt-6 max-w-md">
      <button
        type="button"
        onClick={onBackHome}
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Kembali ke Beranda</span>
      </button>

      <div className="rounded-2xl border border-zinc-200 bg-white p-7 sm:p-8 dark:border-zinc-800 dark:bg-[#111114]">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-[#FAFAFA] text-zinc-900 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>

        <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Masuk ke POS Teknisi
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          Gunakan akun Google Anda untuk mengakses sistem kasir, penerimaan barang, dan sinkronisasi data ke Google Sheets.
        </p>

        {/* Official Google Sign-In Styled Button */}
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={isLoading}
          className="mt-6 flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#DADCE0] bg-white px-4 py-2.5 text-sm font-medium text-[#1F1F1F] transition-colors hover:bg-[#F8F9FA] active:bg-[#F1F3F4] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-700 dark:bg-[#18181B] dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          {isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin text-blue-600 dark:text-blue-400" aria-hidden="true" />
          ) : (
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
          )}
          <span>{isLoading ? 'Menghubungkan ke Google...' : 'Masuk dengan Google'}</span>
        </button>

        {/* Checkbox Ingat Saya */}
        <label className="mt-4 flex cursor-pointer items-start gap-2.5 select-none">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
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

        {errorMessage && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-relaxed text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {errorMessage}
          </p>
        )}
      </div>
    </div>
  );
}
