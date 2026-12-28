import { useEffect, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Download,
  Infinity as InfinityIcon,
  LogOut,
  Monitor,
  Save,
  ShieldCheck,
  Smartphone,
  Store,
  Tablet,
} from 'lucide-react';
import { formatPlanLabel } from '../lib/firebaseDb';
import { getBusinessPreset } from '../lib/businessPresets';
import {
  DEVICE_LAYOUT_OPTIONS,
  type DeviceLayoutMode,
} from '../lib/deviceLayout';
import type {
  LinkedSpreadsheet,
  PosActiveUser,
  PosShopSettings,
  StoreBusinessType,
  StorePlanType,
} from '../types/pos';
import { PosSheetsBar } from './PosSheetsBar';
import { PosPrinterSettingsCard } from './PosPrinterSettingsCard';
import { PosStoreTeamCard } from './PosStoreTeamCard';
import { PosSuperAdminStoresCard } from './PosSuperAdminStoresCard';
import type { ThermalPrinterSettings } from '../lib/thermalPrinter';
import type { AppsScriptConfig } from '../lib/appsScriptSheets';

interface PosSettingsTabProps {
  user: PosActiveUser;
  businessType?: StoreBusinessType;
  storeOwnerUid?: string | null;
  storePlanType?: StorePlanType | null;
  storeExpiresAt?: string | null;
  hasAccessToken: boolean;
  linkedSheet: LinkedSpreadsheet | null;
  hasUnsyncedChanges: boolean;
  isSheetBusy: boolean;
  syncNotice: string | null;
  syncError: string | null;
  intakeCount: number;
  txCount: number;
  stockCount: number;
  poCount: number;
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
  printerSettings?: ThermalPrinterSettings;
  onChangePrinterSettings?: (next: ThermalPrinterSettings) => void;
  onTestPrint?: () => Promise<void>;
  appsScriptConfig?: AppsScriptConfig | null;
  onConnectAppsScript?: (config: AppsScriptConfig) => Promise<void>;
  onDisconnectAppsScript?: () => Promise<void>;
  deviceLayout?: DeviceLayoutMode;
  onChangeDeviceLayout?: (mode: DeviceLayoutMode) => void;
}

const WARRANTY_OPTIONS = ['Tanpa Garansi', '7 Hari', '30 Hari', '90 Hari'] as const;

export function PosSettingsTab({
  user,
  businessType = 'service',
  storeOwnerUid,
  storePlanType,
  storeExpiresAt,
  hasAccessToken,
  linkedSheet,
  hasUnsyncedChanges,
  isSheetBusy,
  syncNotice,
  syncError,
  intakeCount,
  txCount,
  stockCount,
  poCount,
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
  printerSettings,
  onChangePrinterSettings,
  onTestPrint,
  appsScriptConfig,
  onConnectAppsScript,
  onDisconnectAppsScript,
  deviceLayout = 'pc',
  onChangeDeviceLayout,
}: PosSettingsTabProps) {
  const [draft, setDraft] = useState<PosShopSettings>(shopSettings);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft(shopSettings);
  }, [shopSettings]);

  const isSuperAdmin = user.role === 'super_admin';
  const isStoreAdmin = user.role === 'admin_toko';
  const preset = getBusinessPreset(businessType);

  const expiryText =
    storePlanType === 'unlimited'
      ? 'Tanpa batas waktu'
      : storeExpiresAt
        ? `s.d. ${new Intl.DateTimeFormat('id-ID', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          }).format(new Date(storeExpiresAt))}`
        : null;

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
        'Terima kasih telah mempercayakan servis di toko kami.',
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3500);
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Super Admin Store Registry OR Store Google Sheets + Team */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              {isSuperAdmin
                ? 'Panel Super Admin — Pendaftar Toko & Tempo'
                : isStoreAdmin
                  ? 'Google Sheets Toko & Kelola Karyawan'
                  : 'Akun Karyawan & Printer'}
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {isSuperAdmin
                ? 'Firebase hanya menyimpan daftar toko, tempo masa aktif, dan status persetujuan. Data transaksi tiap toko tersimpan di Google Sheets masing-masing toko.'
                : isStoreAdmin
                  ? `Hubungkan Google Sheets milik Anda sendiri untuk menyimpan seluruh data ${preset.showIntakeTab ? `${preset.intakeTabLabel}, ` : ''}Kasir, ${preset.stockTabLabel}, PO, dan Riwayat toko.`
                  : `Akses terbatas untuk operasional harian (${preset.showIntakeTab ? `${preset.intakeTabLabel}, ` : ''}Kasir, lihat ${preset.stockTabLabel} & Riwayat). Pengaturan toko, PO, hapus data, dan cadangan dikelola pemilik toko.`}
            </p>
          </div>

          {!isSuperAdmin && storePlanType && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
              {storePlanType === 'unlimited' ? (
                <InfinityIcon className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                Masa Aktif: {formatPlanLabel(storePlanType)}
                {expiryText ? ` (${expiryText})` : ''}
              </span>
            </div>
          )}
        </div>

        {isSuperAdmin ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white px-5 py-4 dark:border-zinc-800 dark:bg-[#111114]">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-[#FAFAFA] text-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-blue-400">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                      {user.displayName || user.email}
                    </p>
                    <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                      Super Admin
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {user.email} · Penyedia POS
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:border-red-300 hover:text-red-600 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-red-900 dark:hover:text-red-400"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Keluar</span>
              </button>
            </div>

            <PosSuperAdminStoresCard />
          </>
        ) : (
          <>
            {isStoreAdmin ? (
              <PosSheetsBar
                user={user}
                hasAccessToken={hasAccessToken}
                linkedSheet={linkedSheet}
                hasUnsyncedChanges={hasUnsyncedChanges}
                intakeCount={intakeCount}
                stockCount={stockCount}
                poCount={poCount}
                txCount={txCount}
                isBusy={isSheetBusy}
                syncNotice={syncNotice}
                syncError={syncError}
                onReconnectSheets={onReconnectSheets}
                onCreateSpreadsheet={onCreateSpreadsheet}
                onConnectExistingSpreadsheet={onConnectExistingSpreadsheet}
                onPullFromSheets={onPullFromSheets}
                onPushToSheets={onPushToSheets}
                onUnlinkSheet={onUnlinkSheet}
                onLogout={onLogout}
                appsScriptConfig={appsScriptConfig}
                onConnectAppsScript={onConnectAppsScript}
                onDisconnectAppsScript={onDisconnectAppsScript}
              />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white px-5 py-4 dark:border-zinc-800 dark:bg-[#111114]">
                <div className="flex min-w-0 items-center gap-3">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Akun Karyawan'}
                      referrerPolicy="no-referrer"
                      className="h-9 w-9 rounded-full border border-zinc-200 object-cover dark:border-zinc-700"
                    />
                  ) : (
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-200 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                      {(user.displayName || user.email || 'K').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                      {user.displayName || 'Karyawan'}
                    </p>
                    <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                      {user.email} · Karyawan (Akses Terbatas)
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-red-300 hover:text-red-600 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-red-900 dark:hover:text-red-400"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Keluar</span>
                </button>
              </div>
            )}

            {isStoreAdmin && user.storeId && storeOwnerUid && (
              <PosStoreTeamCard
                storeId={user.storeId}
                storeName={user.branch || shopSettings.shopName}
                ownerUid={storeOwnerUid}
              />
            )}

            {onChangeDeviceLayout && (
              <section className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
                <div className="border-b border-zinc-200 pb-3.5 dark:border-zinc-800">
                  <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                    Tampilan Perangkat
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    Pilih tata letak POS yang paling nyaman untuk perangkat ini (tersimpan otomatis di browser ini).
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {DEVICE_LAYOUT_OPTIONS.map((opt) => {
                    const Icon =
                      opt.id === 'hp'
                        ? Smartphone
                        : opt.id === 'tab'
                          ? Tablet
                          : Monitor;
                    const active = deviceLayout === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChangeDeviceLayout(opt.id)}
                        className={`flex flex-col items-start rounded-xl border p-4 text-left transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/30'
                            : 'border-zinc-200 bg-[#FAFAFA] hover:border-zinc-300 dark:border-zinc-800 dark:bg-[#09090B]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Icon
                            className={`h-4 w-4 ${
                              active
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="text-xs font-semibold text-zinc-950 dark:text-zinc-50">
                            {opt.label}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                          {opt.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {printerSettings && onChangePrinterSettings && onTestPrint && (
              <PosPrinterSettingsCard
                settings={printerSettings}
                onChange={onChangePrinterSettings}
                onTestPrint={onTestPrint}
              />
            )}
          </>
        )}
      </section>

      {/* Section 2: Profil Bengkel & Pengaturan Nota (shown for stores, optional for super admin) */}
      {!isSuperAdmin && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleSubmit}
            className={`space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114] ${
              isStoreAdmin ? 'lg:col-span-7' : 'lg:col-span-12'
            }`}
          >
            <div className="flex items-center justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
                    Profil Toko &amp; Format Nota
                  </h2>
                  <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                    {preset.label}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Muncul pada nota kasir{preset.showIntakeTab ? ` dan ${preset.intakeTabLabel.toLowerCase()}` : ''} saat disalin atau dicetak.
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
                  disabled={!isStoreAdmin}
                  className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none disabled:opacity-60 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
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
                  disabled={!isStoreAdmin}
                  placeholder="08xxxxxxxxxx"
                  className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 focus:border-blue-600 focus:outline-none disabled:opacity-60 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
              </div>
            </div>

            <div
              className={`grid grid-cols-1 gap-3 ${
                preset.showWarrantyField ? 'sm:grid-cols-2' : ''
              }`}
            >
              <div>
                <label
                  htmlFor="set-shop-tagline"
                  className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300"
                >
                  Tagline / Bidang Usaha
                </label>
                <input
                  id="set-shop-tagline"
                  type="text"
                  value={draft.tagline}
                  onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
                  disabled={!isStoreAdmin}
                  className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none disabled:opacity-60 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
              </div>

              {preset.showWarrantyField && (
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
                    disabled={!isStoreAdmin}
                    onChange={(e) =>
                      setDraft({ ...draft, defaultWarranty: e.target.value })
                    }
                    className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-2.5 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none disabled:opacity-60 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                  >
                    {WARRANTY_OPTIONS.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>
              )}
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
                disabled={!isStoreAdmin}
                onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                placeholder="Jl. Contoh No. 12, Kota"
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none disabled:opacity-60 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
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
                disabled={!isStoreAdmin}
                onChange={(e) => setDraft({ ...draft, receiptFooter: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-900 focus:border-blue-600 focus:outline-none disabled:opacity-60 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>

            {savedNotice && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Pengaturan toko &amp; nota berhasil disimpan.</span>
              </p>
            )}

            {isStoreAdmin && (
              <button
                type="submit"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>Simpan Pengaturan</span>
              </button>
            )}
          </form>

          {/* Cadangan Data Lokal (Khusus Pemilik Toko) */}
          {isStoreAdmin && (
          <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 lg:col-span-5 dark:border-zinc-800 dark:bg-[#111114]">
            <h2 className="font-display text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              Ringkasan &amp; Cadangan Data
            </h2>
            <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Data tersimpan di Google Sheets toko Anda (dengan cache sementara di browser ini) dan bisa diunduh sebagai file cadangan JSON kapan saja.
            </p>

            <dl className="divide-y divide-zinc-200 border-y border-zinc-200 text-xs dark:divide-zinc-800 dark:border-zinc-800">
              {preset.showIntakeTab && (
                <div className="flex items-center justify-between py-3">
                  <dt className="text-zinc-500 dark:text-zinc-400">
                    Data {preset.intakeTabLabel}
                  </dt>
                  <dd className="font-mono font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
                    {intakeCount} data
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between py-3">
                <dt className="text-zinc-500 dark:text-zinc-400">{preset.stockTabLabel}</dt>
                <dd className="font-mono font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
                  {stockCount} {preset.stockItemUnitLabel}
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="text-zinc-500 dark:text-zinc-400">Purchase Order (PO)</dt>
                <dd className="font-mono font-semibold text-zinc-950 tabular-nums dark:text-zinc-50">
                  {poCount} PO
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
          )}
        </div>
      )}
    </div>
  );
}
