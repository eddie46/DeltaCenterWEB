import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { CheckCircle2, Download, Save, Store } from 'lucide-react';
import type { LinkedSpreadsheet, PosShopSettings } from '../types/pos';
import { PosSheetsBar } from './PosSheetsBar';

interface PosSettingsTabProps {
  user: User;
  hasAccessToken: boolean;
  linkedSheet: LinkedSpreadsheet | null;
  hasUnsyncedChanges: boolean;
  intakeCount: number;
  txCount: number;
  stockCount: number;
  isBusy: boolean;
  syncNotice: string | null;
  syncError: string | null;
  shopSettings: PosShopSettings;
  onSaveShopSettings: (next: PosShopSettings) => void;
  onExportBackupJson: () => void;
  onReconnectSheets: () => Promise<void>;
  onCreateSpreadsheet: (title: string) => Promise<void>;
  onConnectExistingSpreadsheet: (spreadsheetId: string) => Promise<void>;
  onPullFromSheets: () => Promise<void>;
  onPushToSheets: () => Promise<void>;
  onUnlinkSheet: () => void;
  onLogout: () => Promise<void>;
}

const WARRANTY_OPTIONS = ['Tanpa Garansi', '7 Hari', '30 Hari', '90 Hari'] as const;

export function PosSettingsTab({
  user,
  hasAccessToken,
  linkedSheet,
  hasUnsyncedChanges,
  intakeCount,
  txCount,
  stockCount,
  isBusy,
  syncNotice,
  syncError,
  shopSettings,
  onSaveShopSettings,
  onExportBackupJson,
  onReconnectSheets,
  onCreateSpreadsheet,
  onConnectExistingSpreadsheet,
  onPullFromSheets,
  onPushToSheets,
  onUnlinkSheet,
  onLogout,
}: PosSettingsTabProps) {
  const [draft, setDraft] = useState<PosShopSettings>(shopSettings);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSaveShopSettings({
      shopName: draft.shopName.trim() || 'Delta Center',
      tagline: draft.tagline.trim() || 'Servis HP, Laptop & Elektronik',
      phone: draft.phone.trim(),
      address: draft.address.trim(),
      defaultWarranty: draft.defaultWarranty || '30 Hari',
      receiptFooter:
        draft.receiptFooter.trim() ||
        'Terima kasih telah mempercayakan servis di Delta Center.',
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3500);
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Google Account & Google Sheets Sync */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
            Akun Google &amp; Sinkronisasi Google Sheets
          </h2>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Hubungkan spreadsheet Google untuk menyimpan data Penerimaan Service, Stok, dan Riwayat Transaksi.
          </p>
        </div>

        <PosSheetsBar
          user={user}
          hasAccessToken={hasAccessToken}
          linkedSheet={linkedSheet}
          hasUnsyncedChanges={hasUnsyncedChanges}
          intakeCount={intakeCount}
          txCount={txCount}
          stockCount={stockCount}
          isBusy={isBusy}
          syncNotice={syncNotice}
          syncError={syncError}
          onReconnectSheets={onReconnectSheets}
          onCreateSpreadsheet={onCreateSpreadsheet}
          onConnectExistingSpreadsheet={onConnectExistingSpreadsheet}
          onPullFromSheets={onPullFromSheets}
          onPushToSheets={onPushToSheets}
          onUnlinkSheet={onUnlinkSheet}
          onLogout={onLogout}
        />
      </section>

      {/* Section 2: Profil Bengkel & Pengaturan Nota */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 lg:col-span-7 dark:border-zinc-800 dark:bg-[#111114]"
        >
          <div className="flex items-center justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
            <div>
              <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                Profil Toko &amp; Format Nota
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Muncul pada nota kasir dan tanda terima servis saat disalin atau dicetak.
              </p>
            </div>
            <Store className="h-5 w-5 text-zinc-400" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="set-shop-name"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
              >
                Nama Toko / Konter
              </label>
              <input
                id="set-shop-name"
                type="text"
                value={draft.shopName}
                onChange={(e) => setDraft({ ...draft, shopName: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>

            <div>
              <label
                htmlFor="set-shop-phone"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
              >
                No. WhatsApp / Telepon
              </label>
              <input
                id="set-shop-phone"
                type="tel"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                placeholder="08xxxxxxxxxx"
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="set-shop-tagline"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
              >
                Tagline / Bidang Servis
              </label>
              <input
                id="set-shop-tagline"
                type="text"
                value={draft.tagline}
                onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>

            <div>
              <label
                htmlFor="set-default-warranty"
                className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
              >
                Garansi Servis Default
              </label>
              <select
                id="set-default-warranty"
                value={draft.defaultWarranty}
                onChange={(e) =>
                  setDraft({ ...draft, defaultWarranty: e.target.value })
                }
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              >
                {WARRANTY_OPTIONS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="set-shop-address"
              className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
            >
              Alamat Toko (Opsional)
            </label>
            <input
              id="set-shop-address"
              type="text"
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              placeholder="Jl. Contoh No. 12, Kota"
              className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
            />
          </div>

          <div>
            <label
              htmlFor="set-receipt-footer"
              className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
            >
              Catatan Kaki Nota
            </label>
            <textarea
              id="set-receipt-footer"
              rows={2}
              value={draft.receiptFooter}
              onChange={(e) => setDraft({ ...draft, receiptFooter: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
            />
          </div>

          {savedNotice && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Pengaturan toko &amp; nota berhasil disimpan.</span>
            </p>
          )}

          <button
            type="submit"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>Simpan Pengaturan</span>
          </button>
        </form>

        {/* Cadangan Data Lokal */}
        <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 lg:col-span-5 dark:border-zinc-800 dark:bg-[#111114]">
          <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
            Ringkasan &amp; Cadangan Data
          </h2>
          <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
            Seluruh catatan tersimpan otomatis di browser dan dapat disinkronkan ke Google Sheets kapan saja. Anda juga bisa mengunduh salinan cadangan JSON secara lokal.
          </p>

          <dl className="divide-y divide-zinc-200 border-y border-zinc-200 text-xs dark:divide-zinc-800 dark:border-zinc-800">
            <div className="flex items-center justify-between py-3">
              <dt className="text-zinc-500 dark:text-zinc-400">Data Penerimaan Service</dt>
              <dd className="font-mono font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
                {intakeCount} unit
              </dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-zinc-500 dark:text-zinc-400">Jenis Barang Stok</dt>
              <dd className="font-mono font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
                {stockCount} item
              </dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-zinc-500 dark:text-zinc-400">Riwayat Transaksi Kasir</dt>
              <dd className="font-mono font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
                {txCount} nota
              </dd>
            </div>
          </dl>

          <button
            type="button"
            onClick={onExportBackupJson}
            className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-4 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:border-blue-600 hover:text-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-200 dark:hover:border-blue-400"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Unduh Cadangan Data (JSON)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
