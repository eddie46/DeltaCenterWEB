import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  Infinity as InfinityIcon,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  StickyNote,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteStoreBySuperAdmin,
  fetchAllStoresForSuperAdmin,
  fetchPlatformRequireApproval,
  formatPlanLabel,
  getStoreRemainingDays,
  isStoreExpired,
  STORE_PLAN_OPTIONS,
  updatePlatformRequireApproval,
  updateStoreAdminNoteBySuperAdmin,
  updateStoreBusinessTypeBySuperAdmin,
  updateStoreLicenseBySuperAdmin,
  updateStoreStatusBySuperAdmin,
  type DbStore,
} from '../lib/firebaseDb';
import { getBusinessPreset, STORE_BUSINESS_OPTIONS } from '../lib/businessPresets';
import type { AccountStatus, StoreBusinessType, StorePlanType } from '../types/pos';

type FilterTab = 'semua' | 'menunggu' | 'aktif' | 'kedaluwarsa' | 'diblokir';

const STATUS_STYLES: Record<AccountStatus | 'Kedaluwarsa', string> = {
  Aktif: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  Menunggu: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  Kedaluwarsa: 'bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300',
  Diblokir: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300',
};

function formatDateId(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function PosSuperAdminStoresCard() {
  const [stores, setStores] = useState<DbStore[]>([]);
  const [requireApproval, setRequireApproval] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isTogglingPolicy, setIsTogglingPolicy] = useState(false);
  const [busyStoreId, setBusyStoreId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [filterTab, setFilterTab] = useState<FilterTab>('semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal states
  const [licenseTarget, setLicenseTarget] = useState<DbStore | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<StorePlanType>('1_month');
  const [extendFromCurrent, setExtendFromCurrent] = useState(true);
  const [activateOnSave, setActivateOnSave] = useState(true);

  const [noteTarget, setNoteTarget] = useState<DbStore | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<DbStore | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [list, approval] = await Promise.all([
        fetchAllStoresForSuperAdmin(),
        fetchPlatformRequireApproval(),
      ]);
      setStores(list);
      setRequireApproval(approval);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat daftar toko.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const counts = useMemo(() => {
    let menunggu = 0;
    let aktif = 0;
    let kedaluwarsa = 0;
    let diblokir = 0;
    for (const s of stores) {
      if (s.status === 'Menunggu') menunggu += 1;
      else if (s.status === 'Diblokir') diblokir += 1;
      else if (isStoreExpired(s)) kedaluwarsa += 1;
      else aktif += 1;
    }
    return { total: stores.length, menunggu, aktif, kedaluwarsa, diblokir };
  }, [stores]);

  const filteredStores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stores.filter((s) => {
      const expired = s.status === 'Aktif' && isStoreExpired(s);
      const matchesTab =
        filterTab === 'semua'
          ? true
          : filterTab === 'menunggu'
            ? s.status === 'Menunggu'
            : filterTab === 'diblokir'
              ? s.status === 'Diblokir'
              : filterTab === 'kedaluwarsa'
                ? expired
                : s.status === 'Aktif' && !expired;
      const matchesQuery =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.ownerEmail.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        (s.adminNote ?? '').toLowerCase().includes(q);
      return matchesTab && matchesQuery;
    });
  }, [stores, filterTab, searchQuery]);

  const handleToggleApproval = async () => {
    setIsTogglingPolicy(true);
    setNotice(null);
    setError(null);
    try {
      const next = !requireApproval;
      await updatePlatformRequireApproval(next);
      setRequireApproval(next);
      setNotice(
        next
          ? 'Pendaftaran toko baru kini berstatus Menunggu hingga Anda setujui.'
          : 'Pendaftaran toko baru kini langsung berstatus Aktif otomatis.'
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.'
      );
    } finally {
      setIsTogglingPolicy(false);
    }
  };

  const handleChangeStatus = async (store: DbStore, status: AccountStatus) => {
    setBusyStoreId(store.id);
    setNotice(null);
    setError(null);
    try {
      await updateStoreStatusBySuperAdmin(store.id, store.ownerUid, status);
      setStores((prev) =>
        prev.map((s) => (s.id === store.id ? { ...s, status } : s))
      );
      setNotice(`Status toko "${store.name}" diubah menjadi ${status}.`);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal mengubah status toko.'
      );
    } finally {
      setBusyStoreId(null);
    }
  };

  const handleChangeBusinessType = async (
    store: DbStore,
    businessType: StoreBusinessType
  ) => {
    setBusyStoreId(store.id);
    setNotice(null);
    setError(null);
    try {
      await updateStoreBusinessTypeBySuperAdmin(store.id, businessType);
      setStores((prev) =>
        prev.map((s) => (s.id === store.id ? { ...s, businessType } : s))
      );
      setNotice(
        `Jenis usaha toko "${store.name}" diubah ke ${getBusinessPreset(businessType).label}.`
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal mengubah jenis usaha toko.'
      );
    } finally {
      setBusyStoreId(null);
    }
  };

  const openLicenseModal = (store: DbStore) => {
    setLicenseTarget(store);
    setSelectedPlan(store.planType ?? '1_month');
    const rem = getStoreRemainingDays(store);
    setExtendFromCurrent(rem !== null && rem > 0);
    setActivateOnSave(store.status !== 'Aktif');
  };

  const handleSaveLicense = async () => {
    if (!licenseTarget) return;
    setBusyStoreId(licenseTarget.id);
    setNotice(null);
    setError(null);
    try {
      const nextStatus: AccountStatus | undefined = activateOnSave
        ? 'Aktif'
        : undefined;
      const result = await updateStoreLicenseBySuperAdmin({
        storeId: licenseTarget.id,
        ownerUid: licenseTarget.ownerUid,
        planType: selectedPlan,
        status: nextStatus,
        extendFromCurrent,
        currentExpiresAt: licenseTarget.expiresAt ?? null,
      });
      setStores((prev) =>
        prev.map((s) =>
          s.id === licenseTarget.id
            ? {
                ...s,
                planType: selectedPlan,
                expiresAt: result.expiresAt,
                status: nextStatus ?? s.status,
              }
            : s
        )
      );
      setNotice(
        `Tempo toko "${licenseTarget.name}" diatur ke ${formatPlanLabel(selectedPlan)}${
          result.expiresAt ? ` (s.d. ${formatDateId(result.expiresAt)})` : ' (tanpa batas waktu)'
        }${nextStatus === 'Aktif' ? ' dan status diaktifkan.' : '.'}`
      );
      setLicenseTarget(null);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal mengatur tempo toko.'
      );
    } finally {
      setBusyStoreId(null);
    }
  };

  const openNoteModal = (store: DbStore) => {
    setNoteTarget(store);
    setNoteDraft(store.adminNote ?? '');
  };

  const handleSaveNote = async () => {
    if (!noteTarget) return;
    setBusyStoreId(noteTarget.id);
    setNotice(null);
    setError(null);
    try {
      const clean = noteDraft.trim();
      await updateStoreAdminNoteBySuperAdmin(noteTarget.id, clean);
      setStores((prev) =>
        prev.map((s) => (s.id === noteTarget.id ? { ...s, adminNote: clean } : s))
      );
      setNotice(`Catatan untuk toko "${noteTarget.name}" disimpan.`);
      setNoteTarget(null);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan catatan toko.'
      );
    } finally {
      setBusyStoreId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyStoreId(deleteTarget.id);
    setNotice(null);
    setError(null);
    try {
      await deleteStoreBySuperAdmin(deleteTarget);
      setStores((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      setNotice(
        `Toko "${deleteTarget.name}" beserta akun anggotanya telah dihapus dari daftar. File Google Sheets milik pemilik toko tidak tersentuh.`
      );
      setDeleteTarget(null);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal menghapus toko.'
      );
    } finally {
      setBusyStoreId(null);
    }
  };

  return (
    <>
      <div className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6 dark:border-zinc-800 dark:bg-[#111114]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <Store className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
                Kelola Pendaftar Toko ({counts.total})
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Atur persetujuan, masa aktif (7 hari, 1/3/6/12 bulan, unlimited), blokir, atau hapus toko. Data transaksi tiap toko tersimpan di Google Sheets mereka sendiri.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleToggleApproval()}
              disabled={isTogglingPolicy}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                requireApproval
                  ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{requireApproval ? 'Wajib Persetujuan' : 'Auto-Aktif'}</span>
            </button>

            <button
              type="button"
              onClick={() => void loadData()}
              disabled={isLoading}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-[11px] font-semibold text-zinc-700 hover:border-blue-600 hover:text-blue-600 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl border border-zinc-200 bg-[#FAFAFA] px-3.5 py-2.5 dark:border-zinc-800 dark:bg-[#09090B]">
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Total Toko</p>
            <p className="mt-0.5 font-display text-xl font-bold tabular-nums text-zinc-950 dark:text-zinc-50">
              {counts.total}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-[#FAFAFA] px-3.5 py-2.5 dark:border-zinc-800 dark:bg-[#09090B]">
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Aktif</p>
            <p className="mt-0.5 font-display text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {counts.aktif}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-[#FAFAFA] px-3.5 py-2.5 dark:border-zinc-800 dark:bg-[#09090B]">
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Menunggu</p>
            <p className="mt-0.5 font-display text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {counts.menunggu}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-[#FAFAFA] px-3.5 py-2.5 dark:border-zinc-800 dark:bg-[#09090B]">
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Kedaluwarsa</p>
            <p className="mt-0.5 font-display text-xl font-bold tabular-nums text-orange-600 dark:text-orange-400">
              {counts.kedaluwarsa}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-[#FAFAFA] px-3.5 py-2.5 dark:border-zinc-800 dark:bg-[#09090B]">
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Diblokir</p>
            <p className="mt-0.5 font-display text-xl font-bold tabular-nums text-red-600 dark:text-red-400">
              {counts.diblokir}
            </p>
          </div>
        </div>

        {/* Filter & Search */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter status toko">
            {(
              [
                { id: 'semua', label: 'Semua' },
                { id: 'menunggu', label: 'Menunggu' },
                { id: 'aktif', label: 'Aktif' },
                { id: 'kedaluwarsa', label: 'Kedaluwarsa' },
                { id: 'diblokir', label: 'Diblokir' },
              ] as const
            ).map((tab) => {
              const active = filterTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`min-h-8 rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari toko, email, WA, catatan..."
              className="min-h-9 w-full rounded-lg border border-zinc-200 bg-[#FAFAFA] pr-3 pl-9 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
            />
          </div>
        </div>

        {notice && (
          <p className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </p>
        )}

        {filteredStores.length === 0 ? (
          <p className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
            {isLoading
              ? 'Memuat daftar toko...'
              : stores.length === 0
                ? 'Belum ada toko yang mendaftar. Bagikan tautan aplikasi agar pemilik toko bisa login Google dan mendaftarkan konternya.'
                : 'Tidak ada toko yang cocok dengan filter atau pencarian saat ini.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2 pr-3 font-semibold">Toko &amp; Pemilik</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 pr-3 font-semibold">Tempo / Masa Aktif</th>
                  <th className="py-2 pr-3 font-semibold">Sheet Toko</th>
                  <th className="py-2 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {filteredStores.map((s) => {
                  const isBusy = busyStoreId === s.id;
                  const expired = s.status === 'Aktif' && isStoreExpired(s);
                  const displayStatus: AccountStatus | 'Kedaluwarsa' = expired
                    ? 'Kedaluwarsa'
                    : s.status;
                  const remaining = getStoreRemainingDays(s);

                  return (
                    <tr key={s.id} className="align-top text-zinc-800 dark:text-zinc-200">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-zinc-950 dark:text-zinc-50">
                          {s.name}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {s.ownerEmail}
                          {s.phone ? ` · ${s.phone}` : ''}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <select
                            aria-label={`Jenis usaha ${s.name}`}
                            disabled={isBusy}
                            value={s.businessType ?? 'service'}
                            onChange={(e) =>
                              void handleChangeBusinessType(
                                s,
                                e.target.value as StoreBusinessType
                              )
                            }
                            className="rounded-md border border-zinc-200 bg-[#FAFAFA] px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 focus:border-blue-600 focus:outline-none disabled:opacity-50 dark:border-zinc-700 dark:bg-[#09090B] dark:text-zinc-300"
                          >
                            {STORE_BUSINESS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          {s.adminNote && (
                            <p className="inline-flex items-center gap-1 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                              <StickyNote className="h-3 w-3 shrink-0" />
                              <span>{s.adminNote}</span>
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLES[displayStatus]}`}
                        >
                          {displayStatus}
                        </span>
                      </td>

                      <td className="py-3 pr-3">
                        <div className="space-y-0.5">
                          <p className="inline-flex items-center gap-1 font-semibold text-zinc-900 dark:text-zinc-100">
                            {s.planType === 'unlimited' && (
                              <InfinityIcon className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                            )}
                            <span>{formatPlanLabel(s.planType)}</span>
                          </p>
                          {s.planType === 'unlimited' ? (
                            <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                              Tanpa batas waktu
                            </p>
                          ) : s.expiresAt ? (
                            <p
                              className={`text-[11px] tabular-nums ${
                                expired
                                  ? 'font-semibold text-orange-600 dark:text-orange-400'
                                  : remaining !== null && remaining <= 5
                                    ? 'font-semibold text-amber-600 dark:text-amber-400'
                                    : 'text-zinc-500 dark:text-zinc-400'
                              }`}
                            >
                              s.d. {formatDateId(s.expiresAt)}
                              {remaining !== null &&
                                (remaining < 0
                                  ? ` · lewat ${Math.abs(remaining)}h`
                                  : remaining === 0
                                    ? ' · habis hari ini'
                                    : ` · sisa ${remaining}h`)}
                            </p>
                          ) : (
                            <p className="text-[11px] text-zinc-400">
                              Klik Tempo untuk atur
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="py-3 pr-3">
                        {s.sheetUrl ? (
                          <a
                            href={s.sheetUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-36 items-center gap-1 text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                          >
                            <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{s.sheetTitle || 'Terhubung'}</span>
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-[11px] text-zinc-400">Belum terhubung</span>
                        )}
                      </td>

                      <td className="py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openLicenseModal(s)}
                            className="inline-flex items-center gap-1 rounded-md border border-blue-300 bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300"
                          >
                            <CalendarClock className="h-3 w-3" />
                            <span>Tempo</span>
                          </button>

                          {s.status !== 'Aktif' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleChangeStatus(s, 'Aktif')}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                            >
                              <Check className="h-3 w-3" />
                              <span>Setujui</span>
                            </button>
                          )}

                          {s.status === 'Aktif' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleChangeStatus(s, 'Menunggu')}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
                            >
                              <Clock className="h-3 w-3" />
                              <span>Tahan</span>
                            </button>
                          )}

                          {s.status !== 'Diblokir' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleChangeStatus(s, 'Diblokir')}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[10px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                            >
                              <Ban className="h-3 w-3" />
                              <span>Blokir</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openNoteModal(s)}
                            aria-label={`Catatan untuk ${s.name}`}
                            title="Catatan admin"
                            className="inline-flex items-center justify-center rounded-md border border-zinc-200 px-1.5 py-1 text-zinc-600 hover:border-zinc-400 hover:text-zinc-950 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-100"
                          >
                            <StickyNote className="h-3 w-3" />
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setDeleteTarget(s)}
                            aria-label={`Hapus toko ${s.name}`}
                            title="Hapus toko"
                            className="inline-flex items-center justify-center rounded-md border border-zinc-200 px-1.5 py-1 text-zinc-500 hover:border-red-300 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Atur Tempo / Masa Aktif */}
      {licenseTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="license-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="license-modal-title"
                  className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50"
                >
                  Atur Tempo — {licenseTarget.name}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Pilih durasi masa aktif untuk toko ini.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLicenseTarget(null)}
                aria-label="Tutup dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              {STORE_PLAN_OPTIONS.map((opt) => {
                const active = selectedPlan === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSelectedPlan(opt.value)}
                    className={`min-h-11 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-zinc-200 bg-[#FAFAFA] text-zinc-800 hover:border-blue-400 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 space-y-2 text-xs text-zinc-700 dark:text-zinc-300">
              {selectedPlan !== 'unlimited' &&
                licenseTarget.expiresAt &&
                (getStoreRemainingDays(licenseTarget) ?? -1) > 0 && (
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={extendFromCurrent}
                      onChange={(e) => setExtendFromCurrent(e.target.checked)}
                      className="h-4 w-4 rounded border-zinc-300 text-blue-600"
                    />
                    <span>
                      Tambahkan dari sisa masa aktif ({formatDateId(licenseTarget.expiresAt)})
                    </span>
                  </label>
                )}

              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={activateOnSave}
                  onChange={(e) => setActivateOnSave(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-blue-600"
                />
                <span>Langsung set status toko menjadi Aktif</span>
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLicenseTarget(null)}
                className="min-h-9 rounded-lg border border-zinc-200 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyStoreId === licenseTarget.id}
                onClick={() => void handleSaveLicense()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {busyStoreId === licenseTarget.id && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Simpan Tempo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Catatan Admin */}
      {noteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="note-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-[#111114]">
            <h2
              id="note-modal-title"
              className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50"
            >
              Catatan — {noteTarget.name}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Catatan internal khusus Super Admin (misal: riwayat pembayaran, harga khusus, dll).
            </p>
            <textarea
              rows={3}
              maxLength={240}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              placeholder="Contoh: Transfer BCA 150rb, perpanjang tanggal 28."
              className="mt-3 block w-full rounded-xl border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs text-zinc-950 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteTarget(null)}
                className="min-h-9 rounded-lg border border-zinc-200 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyStoreId === noteTarget.id}
                onClick={() => void handleSaveNote()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {busyStoreId === noteTarget.id && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Simpan Catatan</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Konfirmasi Hapus Toko */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-store-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id="delete-store-title"
                  className="font-display text-base font-bold text-zinc-950 dark:text-zinc-50"
                >
                  Hapus Toko &ldquo;{deleteTarget.name}&rdquo;?
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Data pendaftaran toko, akun pemilik ({deleteTarget.ownerEmail}), anggota karyawan, dan undangan terkait akan dihapus permanen. File <strong>Google Sheets</strong> di akun Google milik pemilik toko tidak akan dihapus.
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="min-h-9 rounded-lg border border-zinc-200 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyStoreId === deleteTarget.id}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {busyStoreId === deleteTarget.id && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Ya, Hapus Toko</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
