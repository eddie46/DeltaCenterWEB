import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Loader2,
  LogOut,
  Plus,
  Unlink,
  X,
} from 'lucide-react';
import type { LinkedSpreadsheet, PosActiveUser } from '../types/pos';
import { extractSpreadsheetId } from '../lib/googleSheets';

export type PendingSheetAction =
  | { type: 'create'; title: string }
  | {
      type: 'push';
      intakeCount: number;
      stockCount: number;
      poCount: number;
      txCount: number;
    }
  | { type: 'pull' };

interface PosSheetsBarProps {
  user: PosActiveUser;
  hasAccessToken: boolean;
  linkedSheet: LinkedSpreadsheet | null;
  hasUnsyncedChanges: boolean;
  intakeCount: number;
  stockCount: number;
  poCount: number;
  txCount: number;
  isBusy: boolean;
  syncNotice: string | null;
  syncError: string | null;
  onReconnectSheets: () => Promise<void>;
  onCreateSpreadsheet: (title: string) => Promise<void>;
  onConnectExistingSpreadsheet: (spreadsheetId: string) => Promise<void>;
  onPullFromSheets: () => Promise<void>;
  onPushToSheets: () => Promise<void>;
  onUnlinkSheet: () => void;
  onLogout: () => Promise<void>;
}

export function PosSheetsBar({
  user,
  hasAccessToken,
  linkedSheet,
  hasUnsyncedChanges,
  intakeCount,
  stockCount,
  poCount,
  txCount,
  isBusy,
  syncNotice,
  syncError,
  onReconnectSheets,
  onCreateSpreadsheet,
  onConnectExistingSpreadsheet,
  onPullFromSheets,
  onPushToSheets,
  onUnlinkSheet,
  onLogout,
}: PosSheetsBarProps) {
  const [sheetInput, setSheetInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingSheetAction | null>(null);
  const isStoreAdmin = user.role === 'admin_toko';

  const handleConnectSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsedId = extractSpreadsheetId(sheetInput);
    if (!parsedId) {
      setInputError('Masukkan tautan atau ID Google Sheets yang valid.');
      return;
    }
    setInputError(null);
    await onConnectExistingSpreadsheet(parsedId);
    setSheetInput('');
  };

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);

    if (action.type === 'create') {
      await onCreateSpreadsheet(action.title);
    } else if (action.type === 'push') {
      await onPushToSheets();
    } else if (action.type === 'pull') {
      await onPullFromSheets();
    }
  };

  const formattedLastSync = linkedSheet?.lastSyncedAt
    ? new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(linkedSheet.lastSyncedAt))
    : null;

  return (
    <>
      <div className="no-print rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-[#111114]">
        {/* Top Row: Signed-In User & Logout */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3.5 dark:border-zinc-800">
          <div className="flex min-w-0 items-center gap-3">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Akun Google'}
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-full border border-zinc-200 object-cover dark:border-zinc-700"
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-200 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                {user.displayName || 'Teknisi Delta Center'}
              </p>
              <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                {user.email} · {isStoreAdmin ? 'Pemilik Toko' : 'Karyawan (Akses Terbatas)'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            disabled={isBusy}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-red-300 hover:text-red-600 disabled:opacity-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-red-900 dark:hover:text-red-400"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Keluar</span>
          </button>
        </div>

        {/* Bottom Row: Google Sheets Connection & Sync Controls */}
        <div className="mt-3.5 space-y-3">
          {!linkedSheet && !isStoreAdmin ? (
            <div className="flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-400">
              <FileSpreadsheet
                className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500"
                aria-hidden="true"
              />
              <span>
                Menunggu pemilik toko menghubungkan Google Sheets toko. Pengaturan pembuatan dan penggantian Sheet hanya dapat dilakukan oleh pemilik toko.
              </span>
            </div>
          ) : !hasAccessToken ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-400">
                <FileSpreadsheet
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>
                  {isStoreAdmin ? (
                    <>
                      Login Google Anda diingat. Klik tombol di samping untuk mengaktifkan kembali koneksi{' '}
                      <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                        Google Sheets
                      </strong>
                      {linkedSheet ? ` (${linkedSheet.title})` : ''}.
                    </>
                  ) : (
                    <>
                      Google Sheets toko{' '}
                      <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {linkedSheet?.title}
                      </strong>{' '}
                      sudah disetel pemilik toko. Klik tombol di samping untuk memuat atau menyimpan data bersama.
                    </>
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={onReconnectSheets}
                disabled={isBusy}
                className="inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Sambungkan Google Sheets</span>
              </button>
            </div>
          ) : !linkedSheet ? (
            <div className="space-y-3">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-2.5">
                  <FileSpreadsheet
                    className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                    Google Sheets POS:
                  </span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      setPendingAction({
                        type: 'create',
                        title: 'Delta Center — Data POS Teknisi',
                      })
                    }
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Buat Sheet POS Baru</span>
                  </button>
                </div>

                <form
                  onSubmit={handleConnectSubmit}
                  className="flex flex-1 items-center gap-2 lg:max-w-md"
                >
                  <label htmlFor="pos-sheet-url" className="sr-only">
                    Tautan atau ID Google Sheets dari Delta Center
                  </label>
                  <input
                    id="pos-sheet-url"
                    type="text"
                    value={sheetInput}
                    onChange={(e) => setSheetInput(e.target.value)}
                    placeholder="ID / link Sheet buatan Delta Center..."
                    className="min-h-9 flex-1 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  />
                  <button
                    type="submit"
                    disabled={isBusy || !sheetInput.trim()}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 transition-colors hover:border-blue-600 hover:text-blue-600 disabled:opacity-50 whitespace-nowrap dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-blue-400"
                  >
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Hubungkan</span>
                  </button>
                </form>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Demi keamanan (<span className="font-mono">drive.file</span>), aplikasi hanya bisa mengakses spreadsheet yang dibuat melalui tombol <strong>Buat Sheet POS Baru</strong> (bukan file Sheets lain di Drive Anda).
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <FileSpreadsheet
                    className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span className="truncate font-semibold text-zinc-950 dark:text-zinc-50">
                    {linkedSheet.title}
                  </span>
                  <a
                    href={linkedSheet.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline dark:text-blue-400"
                  >
                    <span>Buka Sheet</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Tab: Penerimaan, Stok &amp; Transaksi
                  {formattedLastSync && ` · Terakhir sinkron ${formattedLastSync}`}
                  {hasUnsyncedChanges && (
                    <span className="font-semibold text-amber-600 dark:text-amber-400">
                      {' '}
                      · Ada perubahan lokal belum disimpan ke Sheets
                    </span>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setPendingAction({ type: 'pull' })}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 transition-colors hover:border-zinc-400 disabled:opacity-50 whitespace-nowrap dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  {isBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Muat dari Sheets</span>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    setPendingAction({
                      type: 'push',
                      intakeCount,
                      stockCount,
                      poCount,
                      txCount,
                    })
                  }
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
                >
                  {isBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Simpan ke Sheets</span>
                </button>

                {isStoreAdmin && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={onUnlinkSheet}
                    aria-label="Putuskan tautan spreadsheet"
                    title="Ganti spreadsheet"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 transition-colors hover:border-zinc-400 hover:text-zinc-900 disabled:opacity-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100"
                  >
                    <Unlink className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {inputError && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">
              {inputError}
            </p>
          )}
          {syncError && (
            <p
              role="alert"
              className="text-xs font-medium text-red-600 dark:text-red-400"
            >
              {syncError}
            </p>
          )}
          {syncNotice && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{syncNotice}</span>
            </p>
          )}
        </div>
      </div>

      {/* Explicit Confirmation Modal for Google Sheets Mutating Operations */}
      {pendingAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sheets-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                </div>
                <h2
                  id="sheets-confirm-title"
                  className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50"
                >
                  {pendingAction.type === 'create'
                    ? 'Buat Spreadsheet Google Sheets Baru?'
                    : pendingAction.type === 'push'
                      ? 'Simpan & Perbarui Data di Google Sheets?'
                      : 'Muat Data dari Google Sheets?'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                aria-label="Tutup dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              {pendingAction.type === 'create' ? (
                <p>
                  Aplikasi akan membuat file Google Sheets baru berjudul{' '}
                  <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                    &ldquo;{pendingAction.title}&rdquo;
                  </strong>{' '}
                  di akun Google Anda beserta tab{' '}
                  <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                    Penerimaan
                  </strong>
                  ,{' '}
                  <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                    Stok
                  </strong>
                  , dan{' '}
                  <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                    Transaksi
                  </strong>
                  .
                </p>
              ) : pendingAction.type === 'push' ? (
                <>
                  <p>
                    Data pada tab{' '}
                    <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                      Penerimaan
                    </strong>
                    ,{' '}
                    <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                      Stok
                    </strong>
                    , dan{' '}
                    <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                      Transaksi
                    </strong>{' '}
                    di spreadsheet{' '}
                    <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                      &ldquo;{linkedSheet?.title}&rdquo;
                    </strong>{' '}
                    akan diperbarui sesuai data POS saat ini:
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-zinc-700 dark:text-zinc-300">
                    <li className="tabular-nums">
                      {pendingAction.intakeCount} baris data Penerimaan Service
                    </li>
                    <li className="tabular-nums">
                      {pendingAction.stockCount} baris data Stok Sparepart
                    </li>
                    <li className="tabular-nums">
                      {pendingAction.poCount} baris data Purchase Order (PO)
                    </li>
                    <li className="tabular-nums">
                      {pendingAction.txCount} baris Riwayat Transaksi Kasir
                    </li>
                  </ul>
                </>
              ) : (
                <p>
                  Data Penerimaan Service, Stok, Purchase Order (PO), dan Riwayat Transaksi yang tampil di browser ini akan diganti dengan data terbaru dari spreadsheet{' '}
                  <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                    &ldquo;{linkedSheet?.title}&rdquo;
                  </strong>
                  .
                </p>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="min-h-9 rounded-lg border border-zinc-200 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmAction}
                className="min-h-9 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
              >
                {pendingAction.type === 'create'
                  ? 'Ya, Buat Sheet'
                  : pendingAction.type === 'push'
                    ? 'Konfirmasi Simpan'
                    : 'Ya, Muat Data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
