import {
  ArrowLeft,
  Boxes,
  ClipboardList,
  FileSpreadsheet,
  History,
  LogOut,
  Monitor,
  Receipt,
  Settings,
  Smartphone,
  Tablet,
  UtensilsCrossed,
  Wrench,
} from 'lucide-react';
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
} from '../types/pos';

export type PosSection =
  | 'beranda'
  | 'service'
  | 'kasir'
  | 'stok'
  | 'po'
  | 'riwayat'
  | 'pengaturan';

interface PosBerandaViewProps {
  user: PosActiveUser;
  businessType?: StoreBusinessType;
  shopSettings: PosShopSettings;
  linkedSheet: LinkedSpreadsheet | null;
  hasUnsyncedChanges: boolean;
  activeServiceCount: number;
  readyServiceCount: number;
  stockCount: number;
  lowStockCount: number;
  poActiveCount: number;
  poPendingUnits: number;
  txCount: number;
  todayRevenue: number;
  totalReceivable: number;
  onBackHome: () => void;
  onSelectSection: (section: Exclude<PosSection, 'beranda'>) => void;
  onLogout: () => Promise<void>;
  deviceLayout?: DeviceLayoutMode;
  onChangeDeviceLayout?: (mode: DeviceLayoutMode) => void;
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function PosBerandaView({
  user,
  businessType = 'service',
  shopSettings,
  linkedSheet,
  hasUnsyncedChanges,
  activeServiceCount,
  readyServiceCount,
  stockCount,
  lowStockCount,
  poActiveCount,
  poPendingUnits,
  txCount,
  todayRevenue,
  totalReceivable,
  onBackHome,
  onSelectSection,
  onLogout,
  deviceLayout = 'pc',
  onChangeDeviceLayout,
}: PosBerandaViewProps) {
  const isEmployee = user.role === 'pengguna';
  const isSimpleMode = businessType !== 'service';
  const preset = getBusinessPreset(businessType);
  const IntakeIcon = businessType === 'fnb' ? UtensilsCrossed : Wrench;

  const kasirSubtitle =
    businessType === 'fnb'
      ? 'Pesan menu & bayar cepat'
      : businessType === 'retail'
        ? 'Jual produk & cetak struk'
        : 'Transaksi servis, sparepart & nota';

  const serviceCard = {
    id: 'service' as const,
    label: preset.intakeTabLabel,
    subtitle: businessType === 'fnb' ? 'Antrean meja & dapur' : preset.intakeCardSubtitle,
    meta: `${activeServiceCount} aktif · ${readyServiceCount} ${preset.intakeReadyLabel}`,
    icon: IntakeIcon,
  };

  const kasirCard = {
    id: 'kasir' as const,
    label: 'Kasir',
    subtitle: kasirSubtitle,
    meta: isSimpleMode ? 'Mulai transaksi' : 'Buat nota baru',
    icon: Receipt,
  };

  const stokCard = {
    id: 'stok' as const,
    label: businessType === 'fnb' ? 'Menu' : businessType === 'retail' ? 'Produk' : preset.stockTabLabel,
    subtitle: isSimpleMode
      ? businessType === 'fnb'
        ? 'Daftar menu & harga'
        : 'Daftar produk & stok'
      : isEmployee
        ? preset.stockCardSubtitleEmployee
        : preset.stockCardSubtitle,
    meta:
      lowStockCount > 0
        ? `${stockCount} ${preset.stockItemUnitLabel} · ${lowStockCount} menipis`
        : `${stockCount} ${preset.stockItemUnitLabel} tersedia`,
    icon: Boxes,
  };

  const poCard = {
    id: 'po' as const,
    label: 'PO',
    subtitle: 'Purchase order & restock supplier',
    meta:
      poActiveCount > 0
        ? `${poActiveCount} PO aktif · ${poPendingUnits} unit`
        : 'Buat PO baru',
    icon: ClipboardList,
  };

  const riwayatCard = {
    id: 'riwayat' as const,
    label: isSimpleMode ? 'Riwayat' : 'History / Rekap',
    subtitle: isSimpleMode
      ? 'Daftar transaksi & omzet'
      : isEmployee
        ? 'Riwayat nota & pelunasan DP'
        : 'Riwayat nota, omzet & pelunasan DP',
    meta: `${txCount} transaksi`,
    icon: History,
  };

  const pengaturanCard = {
    id: 'pengaturan' as const,
    label: 'Pengaturan',
    subtitle:
      user.role === 'super_admin'
        ? 'Kelola toko terdaftar & tempo'
        : user.role === 'admin_toko'
          ? isSimpleMode
            ? 'Sheets, karyawan & struk'
            : 'Google Sheets, karyawan & nota'
          : 'Akun karyawan & info toko',
    meta:
      user.role === 'super_admin'
        ? 'Panel Super Admin'
        : isEmployee
          ? 'Akun & printer'
          : linkedSheet
            ? hasUnsyncedChanges
              ? 'Belum disimpan'
              : 'Sheets terhubung'
            : 'Hubungkan Sheets',
    icon: Settings,
  };

  const allMenuCards: Array<{
    id: Exclude<PosSection, 'beranda'>;
    label: string;
    subtitle: string;
    meta: string;
    icon: typeof Wrench;
  }> = isSimpleMode
    ? [
        kasirCard,
        ...(preset.showIntakeTab ? [serviceCard] : []),
        stokCard,
        riwayatCard,
        pengaturanCard,
      ]
    : [
        ...(preset.showIntakeTab ? [serviceCard] : []),
        kasirCard,
        stokCard,
        poCard,
        riwayatCard,
        pengaturanCard,
      ];

  const menuCards = isEmployee
    ? allMenuCards.filter((item) => item.id !== 'po')
    : allMenuCards;

  const isHpLayout = deviceLayout === 'hp';
  const isTabLayout = deviceLayout === 'tab';
  const isStoreAdmin = user.role === 'admin_toko';
  const LAYOUT_ICONS: Record<DeviceLayoutMode, typeof Monitor> = {
    hp: Smartphone,
    tab: Tablet,
    pc: Monitor,
  };

  return (
    <div className={isHpLayout ? 'space-y-4' : isTabLayout ? 'space-y-6' : 'space-y-8'}>
      {/* Header & Account Strip */}
      <div
        className={`flex flex-col gap-2.5 border-b border-zinc-200 dark:border-zinc-800 ${
          isHpLayout ? 'pb-3' : 'gap-3 pb-4 sm:flex-row sm:items-end sm:justify-between sm:pb-5'
        }`}
      >
        <div>
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1 font-medium transition-colors hover:text-blue-600 dark:hover:text-blue-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Beranda</span>
            </button>
            <span aria-hidden="true">/</span>
            <span className="truncate">Beranda POS · {shopSettings.tagline}</span>
          </div>
          <h1
            className={`mt-1.5 font-display font-bold tracking-tight text-zinc-950 dark:text-zinc-50 ${
              isHpLayout ? 'text-2xl' : isTabLayout ? 'text-3xl' : 'text-3xl sm:text-4xl'
            }`}
          >
            {shopSettings.shopName}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onChangeDeviceLayout && (
            <div
              role="group"
              aria-label="Pilih tampilan perangkat"
              className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-[#111114]"
            >
              {DEVICE_LAYOUT_OPTIONS.map((opt) => {
                const Icon = LAYOUT_ICONS[opt.id];
                const active = deviceLayout === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeDeviceLayout(opt.id)}
                    title={`Tampilan ${opt.label}`}
                    className={`inline-flex min-h-8 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{opt.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => onSelectSection('pengaturan')}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-blue-600 hover:text-blue-600 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-300 dark:hover:border-blue-400"
          >
            {isEmployee ? (
              <Settings
                className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400"
                aria-hidden="true"
              />
            ) : (
              <FileSpreadsheet
                className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
            )}
            <span className="max-w-44 truncate">
              {user.role === 'super_admin'
                ? 'Kelola Toko & Tempo'
                : isEmployee
                  ? 'Akun Karyawan'
                  : linkedSheet
                    ? hasUnsyncedChanges
                      ? 'Simpan ke Sheets*'
                      : linkedSheet.title
                    : 'Hubungkan Sheets'}
            </span>
          </button>

          <div className="flex items-center gap-2.5 text-xs text-zinc-600 dark:text-zinc-400">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Foto profil'}
                referrerPolicy="no-referrer"
                className="h-7 w-7 rounded-full border border-zinc-200 object-cover dark:border-zinc-700"
              />
            ) : null}
            <span className="hidden max-w-40 truncate sm:inline">
              {user.displayName || user.email}
            </span>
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
      </div>

      {/* Quiet Summary Metrics Strip */}
      {isEmployee ? (
        <div
          className={`grid grid-cols-2 gap-6 ${
            isSimpleMode && !preset.showIntakeTab ? 'sm:grid-cols-3' : 'sm:grid-cols-4'
          }`}
        >
          {preset.showIntakeTab ? (
            <>
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {preset.intakeActiveLabel}
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-blue-600 tabular-nums dark:text-blue-400">
                  {activeServiceCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {businessType === 'fnb' ? 'Siap Saji' : 'Siap Diambil'}
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                  {readyServiceCount}
                </p>
              </div>
            </>
          ) : (
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Transaksi</p>
              <p className="mt-1 font-display text-2xl font-bold text-blue-600 tabular-nums dark:text-blue-400">
                {txCount}
              </p>
            </div>
          )}
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Total {businessType === 'fnb' ? 'Menu' : businessType === 'retail' ? 'Produk' : preset.stockTabLabel}
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
              {stockCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Stok Menipis</p>
            <p
              className={`mt-1 font-display text-2xl font-bold tabular-nums ${
                lowStockCount > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {lowStockCount}
            </p>
          </div>
        </div>
      ) : (
        <div
          className={`grid ${
            isHpLayout
              ? 'grid-cols-2 gap-4'
              : isTabLayout
                ? 'grid-cols-2 gap-5 sm:grid-cols-3'
                : isSimpleMode && totalReceivable === 0
                  ? 'grid-cols-2 gap-6 sm:grid-cols-3'
                  : 'grid-cols-2 gap-6 sm:grid-cols-4'
          }`}
        >
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Omzet Hari Ini</p>
            <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
              {formatRupiah(todayRevenue)}
            </p>
          </div>
          {preset.showIntakeTab ? (
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {preset.intakeActiveLabel}
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-blue-600 tabular-nums dark:text-blue-400">
                {activeServiceCount}
              </p>
            </div>
          ) : (
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Total Transaksi</p>
              <p className="mt-1 font-display text-2xl font-bold text-blue-600 tabular-nums dark:text-blue-400">
                {txCount}
              </p>
            </div>
          )}
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Stok Menipis</p>
            <p
              className={`mt-1 font-display text-2xl font-bold tabular-nums ${
                lowStockCount > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {lowStockCount}
            </p>
          </div>
          {(!isSimpleMode || totalReceivable > 0) && (
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Sisa Piutang DP</p>
              <p className="mt-1 font-display text-2xl font-bold text-zinc-950 tabular-nums dark:text-zinc-50">
                {formatRupiah(totalReceivable)}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Icon Menu Cards */}
      <div>
        <h2 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
          Menu Utama POS
        </h2>

        <div
          className={`grid ${
            isHpLayout
              ? 'mt-2.5 grid-cols-2 gap-2'
              : isTabLayout
                ? 'mt-4 grid-cols-2 gap-3.5 sm:grid-cols-3'
                : menuCards.length <= 4
                  ? 'mt-4 grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4'
                  : menuCards.length === 5
                    ? 'mt-4 grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5'
                    : 'mt-4 grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6'
          }`}
        >
          {menuCards.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`group flex flex-col items-center rounded-2xl border border-zinc-200 bg-white text-center transition-all hover:border-blue-600 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-zinc-800 dark:bg-[#111114] dark:hover:border-blue-400 ${
                  isHpLayout ? 'px-3 py-3.5' : 'px-4 py-7'
                }`}
              >
                <span
                  className={`flex items-center justify-center rounded-xl border border-zinc-200 bg-[#FAFAFA] text-zinc-900 transition-colors group-hover:border-blue-600/30 group-hover:bg-blue-600/10 group-hover:text-blue-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100 dark:group-hover:border-blue-400/30 dark:group-hover:bg-blue-500/15 dark:group-hover:text-blue-400 ${
                    isHpLayout ? 'h-10 w-10' : 'h-13 w-13'
                  }`}
                >
                  <Icon className={isHpLayout ? 'h-4.5 w-4.5' : 'h-6 w-6'} aria-hidden="true" />
                </span>

                <span
                  className={`font-display font-semibold text-zinc-950 transition-colors group-hover:text-blue-600 dark:text-zinc-50 dark:group-hover:text-blue-400 ${
                    isHpLayout ? 'mt-2 text-xs' : 'mt-4 text-base'
                  }`}
                >
                  {item.label}
                </span>

                {!isHpLayout && (
                  <span className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                    {item.subtitle}
                  </span>
                )}

                <span
                  className={`font-mono text-[11px] font-medium text-zinc-500 tabular-nums dark:text-zinc-400 ${
                    isHpLayout ? 'mt-0.5' : 'mt-2.5 text-zinc-600'
                  }`}
                >
                  {item.meta}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
