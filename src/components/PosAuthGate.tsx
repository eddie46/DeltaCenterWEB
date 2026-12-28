import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Ban,
  CalendarX2,
  Clock,
  Coffee,
  Loader2,
  LogOut,
  Phone,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Store,
  Wrench,
} from 'lucide-react';
import {
  registerNewStore,
  signInWithGooglePos,
  signOutPos,
  type ResolvedAccountState,
} from '../lib/firebaseDb';
import {
  STORE_BUSINESS_OPTIONS,
  getBusinessPreset,
} from '../lib/businessPresets';
import type { StoreBusinessType } from '../types/pos';

interface PosAuthGateProps {
  accountState: ResolvedAccountState;
  onRefreshAccount: () => Promise<void>;
  onAccountUpdated: (next: ResolvedAccountState) => void;
  onBackHome: () => void;
}

export function PosAuthGate({
  accountState,
  onRefreshAccount,
  onAccountUpdated,
  onBackHome,
}: PosAuthGateProps) {
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [storeName, setStoreName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [businessType, setBusinessType] = useState<StoreBusinessType>('service');

  const handleGoogleLogin = async () => {
    setErrorMessage(null);
    setIsBusy(true);
    try {
      await signInWithGooglePos();
      await onRefreshAccount();
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user') {
        setErrorMessage('Jendela login Google ditutup sebelum selesai.');
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMessage(
          'Domain ini belum diizinkan di Firebase Authentication (Authorized domains).'
        );
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : 'Gagal masuk dengan Google.'
        );
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleRegisterStore = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (accountState.kind !== 'needs_store_onboarding') return;
    setErrorMessage(null);

    const cleanName = storeName.trim();
    const cleanWa = whatsapp.trim();
    if (cleanName.length < 2) {
      setErrorMessage('Masukkan nama toko atau konter (minimal 2 karakter).');
      return;
    }
    const digitsOnly = cleanWa.replace(/[\s\-()]/g, '');
    if (!/^\+?[0-9]{8,16}$/.test(digitsOnly)) {
      setErrorMessage('Masukkan nomor WhatsApp aktif (8–16 digit angka).');
      return;
    }

    setIsBusy(true);
    try {
      const next = await registerNewStore({
        user: accountState.user,
        storeName: cleanName,
        whatsapp: cleanWa,
        businessType,
      });
      onAccountUpdated(next);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal mendaftarkan toko.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleCheckStatus = async () => {
    setErrorMessage(null);
    setIsBusy(true);
    try {
      await onRefreshAccount();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memeriksa status akun.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleSignOut = async () => {
    setErrorMessage(null);
    setIsBusy(true);
    try {
      await signOutPos();
      onAccountUpdated({ kind: 'signed_out' });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="mx-auto mt-6 max-w-md sm:mt-10">
      <button
        type="button"
        onClick={onBackHome}
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Kembali ke Beranda</span>
      </button>

      <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8 dark:border-zinc-800 dark:bg-[#111114]">
        {/* SIGNED OUT — 1-click Google Login */}
        {accountState.kind === 'signed_out' && (
          <div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-[#FAFAFA] text-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-blue-400">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>

            <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Masuk ke Portal POS
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Cukup satu klik dengan akun Google Anda. Tampilan POS otomatis menyesuaikan jenis usaha (Service, Restoran/Cafe, atau Retail) dan tersimpan di <strong>Google Sheets milik toko sendiri</strong>.
            </p>

            <button
              type="button"
              onClick={() => void handleGoogleLogin()}
              disabled={isBusy}
              className="mt-6 flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-zinc-300 bg-white px-4 py-3 text-sm font-semibold text-zinc-900 shadow-xs transition-colors hover:bg-zinc-50 active:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700 dark:bg-[#18181B] dark:text-zinc-50 dark:hover:bg-zinc-800"
            >
              {isBusy ? (
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
              ) : (
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
              )}
              <span>{isBusy ? 'Membuka login Google...' : 'Masuk dengan Google'}</span>
            </button>

            <div className="mt-5 space-y-1.5 border-t border-zinc-200 pt-4 text-[11px] leading-relaxed text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <p>
                <strong className="text-zinc-700 dark:text-zinc-300">Pemilik toko baru:</strong>{' '}
                login Google lalu isi nama toko untuk langsung menjadi Admin Toko.
              </p>
              <p>
                <strong className="text-zinc-700 dark:text-zinc-300">Karyawan:</strong>{' '}
                cukup login menggunakan email Google yang sudah ditambahkan Admin Toko Anda.
              </p>
            </div>
          </div>
        )}

        {/* STORE ONBOARDING — 2 simple fields */}
        {accountState.kind === 'needs_store_onboarding' && (
          <form onSubmit={handleRegisterStore} className="space-y-4" noValidate>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-[#FAFAFA] text-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-blue-400">
              <Store className="h-5 w-5" aria-hidden="true" />
            </div>

            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                Daftarkan Toko Anda
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                Masuk sebagai <strong className="font-semibold text-zinc-900 dark:text-zinc-100">{accountState.user.email}</strong>. Lengkapi nama toko untuk menjadi <strong>Admin Toko</strong> dan mengelola karyawan Anda sendiri.
              </p>
            </div>

            <div>
              <p className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Jenis Usaha
              </p>
              <div className="grid grid-cols-1 gap-2">
                {STORE_BUSINESS_OPTIONS.map((opt) => {
                  const selected = businessType === opt.value;
                  const Icon =
                    opt.value === 'fnb'
                      ? Coffee
                      : opt.value === 'retail'
                        ? ShoppingBag
                        : Wrench;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={isBusy}
                      onClick={() => setBusinessType(opt.value)}
                      aria-pressed={selected}
                      className={`flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/30'
                          : 'border-zinc-200 bg-[#FAFAFA] hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#09090B] dark:hover:border-zinc-700'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                          selected
                            ? 'border-blue-200 bg-white text-blue-600 dark:border-blue-800 dark:bg-zinc-900 dark:text-blue-400'
                            : 'border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400'
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                          {opt.label}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                          {opt.description}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="onboard-store-name"
                className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Nama Usaha / Toko
              </label>
              <div className="relative">
                <Store
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
                  aria-hidden="true"
                />
                <input
                  id="onboard-store-name"
                  type="text"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  disabled={isBusy}
                  placeholder={getBusinessPreset(businessType).storeNamePlaceholder}
                  className="min-h-11 w-full rounded-xl border border-zinc-200 bg-[#FAFAFA] py-2.5 pr-3.5 pl-10 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="onboard-wa"
                className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Nomor WhatsApp Toko
              </label>
              <div className="relative">
                <Phone
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
                  aria-hidden="true"
                />
                <input
                  id="onboard-wa"
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  disabled={isBusy}
                  placeholder="081234567890"
                  className="min-h-11 w-full rounded-xl border border-zinc-200 bg-[#FAFAFA] py-2.5 pr-3.5 pl-10 font-mono text-sm text-zinc-950 placeholder:font-sans placeholder:text-zinc-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              {isBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{isBusy ? 'Mendaftarkan toko...' : 'Mulai Kelola Toko'}</span>
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <span>Karyawan? Minta Admin Toko undang email Anda.</span>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1 font-semibold text-zinc-700 hover:text-red-600 dark:text-zinc-300"
              >
                <LogOut className="h-3 w-3" aria-hidden="true" />
                <span>Ganti akun</span>
              </button>
            </div>
          </form>
        )}

        {/* PENDING APPROVAL */}
        {accountState.kind === 'pending_store' && (
          <div className="space-y-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </div>

            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                Menunggu Persetujuan
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Toko <strong>{accountState.store.name}</strong> sudah terdaftar. Silakan tunggu penyedia POS menyetujui akun Anda untuk mulai menggunakan seluruh fitur.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCheckStatus()}
                disabled={isBusy}
                className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                <span>Cek Status</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={isBusy}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 hover:border-red-300 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-300"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        )}

        {/* EXPIRED STORE */}
        {accountState.kind === 'expired_store' && (
          <div className="space-y-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-900/50 dark:bg-orange-950/30 dark:text-orange-300">
              <CalendarX2 className="h-5 w-5" aria-hidden="true" />
            </div>

            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                Masa Aktif Berakhir
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Masa aktif toko <strong>{accountState.store.name}</strong> telah berakhir
                {accountState.store.expiresAt
                  ? ` pada ${new Intl.DateTimeFormat('id-ID', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    }).format(new Date(accountState.store.expiresAt))}`
                  : ''}
                . Hubungi penyedia POS untuk memperpanjang tempo. Data Google Sheets Anda tetap aman.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCheckStatus()}
                disabled={isBusy}
                className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                <span>Cek Status</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={isBusy}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 hover:border-red-300 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-300"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        )}

        {/* BLOCKED */}
        {accountState.kind === 'blocked' && (
          <div className="space-y-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              <Ban className="h-5 w-5" aria-hidden="true" />
            </div>

            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                Akses Dinonaktifkan
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Akses toko atau akun karyawan Anda saat ini sedang diblokir. Hubungi Admin Toko atau penyedia POS untuk mengaktifkannya kembali.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={isBusy}
              className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-700 hover:border-red-300 hover:text-red-600 dark:border-zinc-700 dark:text-zinc-300"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        )}

        {errorMessage && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-relaxed text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {errorMessage}
          </p>
        )}
      </div>
    </div>
  );
}
