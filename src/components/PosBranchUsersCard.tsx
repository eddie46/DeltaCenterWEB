import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  createEmployeeAccount,
  fetchRegisteredUsers,
  updateUserAccess,
  type RegisteredUserSummary,
} from '../lib/adminAuth';
import type { AccountStatus } from '../types/pos';

interface PosBranchUsersCardProps {
  branchName?: string | null;
}

const STATUS_STYLES: Record<AccountStatus, string> = {
  Aktif: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  Menunggu: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  Diblokir: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300',
};

export function PosBranchUsersCard({ branchName }: PosBranchUsersCardProps) {
  const [users, setUsers] = useState<RegisteredUserSummary[]>([]);
  const [loadedFromSheet, setLoadedFromSheet] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add Employee form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [empUsername, setEmpUsername] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empWhatsapp, setEmpWhatsapp] = useState('');
  const [empPassword, setEmpPassword] = useState('');
  const [empConfirmPassword, setEmpConfirmPassword] = useState('');
  const [showEmpPassword, setShowEmpPassword] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadBranchUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchRegisteredUsers();
      setUsers(result.users);
      setLoadedFromSheet(result.loadedFromSheet);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat daftar karyawan toko.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBranchUsers();
  }, [loadBranchUsers]);

  const resetAddForm = () => {
    setEmpUsername('');
    setEmpEmail('');
    setEmpWhatsapp('');
    setEmpPassword('');
    setEmpConfirmPassword('');
    setShowEmpPassword(false);
    setFormError(null);
  };

  const handleAddEmployee = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setNotice(null);

    const cleanUser = empUsername.trim();
    const cleanEmail = empEmail.trim();
    const cleanWa = empWhatsapp.trim();

    if (!/^[a-zA-Z0-9._-]{3,40}$/.test(cleanUser)) {
      setFormError(
        'Username karyawan harus 3–40 karakter (huruf, angka, titik, garis bawah, atau strip).'
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setFormError('Masukkan alamat email karyawan yang valid.');
      return;
    }
    const digitsOnly = cleanWa.replace(/[\s\-()]/g, '');
    if (!/^\+?[0-9]{8,16}$/.test(digitsOnly)) {
      setFormError('Nomor WhatsApp harus berisi 8–16 digit angka (contoh: 081234567890).');
      return;
    }
    if (empPassword.length < 6) {
      setFormError('Password karyawan minimal 6 karakter.');
      return;
    }
    if (empPassword !== empConfirmPassword) {
      setFormError('Konfirmasi password karyawan tidak cocok.');
      return;
    }

    setIsCreating(true);
    try {
      const res = await createEmployeeAccount({
        username: cleanUser,
        email: cleanEmail,
        whatsapp: cleanWa,
        password: empPassword,
      });
      setUsers((prev) => [res.user, ...prev.filter((u) => u.id !== res.user.id)]);
      setNotice(res.notice);
      resetAddForm();
      setShowAddForm(false);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menambahkan akun karyawan.'
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleStatusChange = async (
    target: RegisteredUserSummary,
    status: AccountStatus
  ) => {
    setBusyUserId(target.id);
    setNotice(null);
    setError(null);
    try {
      const res = await updateUserAccess({
        id: target.id,
        username: target.username,
        status,
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === target.id
            ? { ...u, status, syncedToSheet: res.syncedToSheet || u.syncedToSheet }
            : u
        )
      );
      setNotice(res.notice);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal memperbarui status karyawan.'
      );
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3.5 dark:border-zinc-800">
        <div className="flex items-center gap-2.5">
          <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <div>
            <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Karyawan Toko {branchName ? `— ${branchName}` : ''} ({users.length})
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {loadedFromSheet
                ? 'Tambahkan akun kasir/teknisi untuk toko Anda sendiri atau aktifkan/blokir akses karyawan.'
                : 'Akun karyawan otomatis terikat ke toko Anda dan langsung aktif untuk login POS.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setShowAddForm((prev) => !prev);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors ${
              showAddForm
                ? 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-[#18181B] dark:text-zinc-200'
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
            }`}
          >
            {showAddForm ? (
              <>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tutup Form</span>
              </>
            ) : (
              <>
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tambah Karyawan</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void loadBranchUsers()}
            disabled={isLoading}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 transition-colors hover:border-indigo-600 hover:text-indigo-600 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300"
          >
            <RefreshCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>

      {/* Add Employee Form (locked strictly to this Admin Toko's own branch & role 'pengguna') */}
      {showAddForm && (
        <form
          onSubmit={handleAddEmployee}
          className="space-y-3 rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/20"
          noValidate
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Tambah Akun Karyawan Baru (Peran: Pengguna)
            </h4>
            {branchName && (
              <span className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                Toko: {branchName}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="emp-username"
                className="mb-1 block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Username
              </label>
              <input
                id="emp-username"
                type="text"
                autoComplete="off"
                value={empUsername}
                onChange={(e) => setEmpUsername(e.target.value)}
                disabled={isCreating}
                placeholder="kasir_andi"
                className="min-h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-indigo-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>

            <div>
              <label
                htmlFor="emp-email"
                className="mb-1 block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Email
              </label>
              <input
                id="emp-email"
                type="email"
                autoComplete="off"
                value={empEmail}
                onChange={(e) => setEmpEmail(e.target.value)}
                disabled={isCreating}
                placeholder="andi@toko.com"
                className="min-h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-indigo-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>

            <div>
              <label
                htmlFor="emp-wa"
                className="mb-1 block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Nomor WhatsApp
              </label>
              <input
                id="emp-wa"
                type="tel"
                autoComplete="off"
                value={empWhatsapp}
                onChange={(e) => setEmpWhatsapp(e.target.value)}
                disabled={isCreating}
                placeholder="081234567890"
                className="min-h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-950 placeholder:font-sans placeholder:text-zinc-400 focus:border-indigo-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="emp-password"
                className="mb-1 block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Password Awal
              </label>
              <div className="relative">
                <input
                  id="emp-password"
                  type={showEmpPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={empPassword}
                  onChange={(e) => setEmpPassword(e.target.value)}
                  disabled={isCreating}
                  placeholder="Minimal 6 karakter"
                  className="min-h-10 w-full rounded-lg border border-zinc-200 bg-white py-2 pr-10 pl-3 text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-indigo-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => setShowEmpPassword((prev) => !prev)}
                  aria-label={showEmpPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  {showEmpPassword ? (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="emp-confirm"
                className="mb-1 block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Konfirmasi Password
              </label>
              <input
                id="emp-confirm"
                type={showEmpPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={empConfirmPassword}
                onChange={(e) => setEmpConfirmPassword(e.target.value)}
                disabled={isCreating}
                placeholder="Ulangi password karyawan"
                className="min-h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 focus:border-indigo-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
          </div>

          {formError && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {formError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                resetAddForm();
                setShowAddForm(false);
              }}
              disabled={isCreating}
              className="inline-flex min-h-9 items-center rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-[#18181B] dark:text-zinc-200"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
            >
              {isCreating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isCreating ? 'Menyimpan...' : 'Simpan Karyawan'}</span>
            </button>
          </div>
        </form>
      )}

      {notice && (
        <p className="flex items-start gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-900 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-200">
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

      {users.length === 0 ? (
        <p className="py-2 text-xs text-zinc-500 dark:text-zinc-400">
          {isLoading
            ? 'Memuat daftar karyawan...'
            : 'Belum ada karyawan di toko ini. Klik "Tambah Karyawan" untuk membuat akun kasir atau teknisi.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <th className="py-2 pr-3 font-semibold">Akun</th>
                <th className="py-2 pr-3 font-semibold">Kontak</th>
                <th className="py-2 pr-3 font-semibold">Status Login</th>
                <th className="py-2 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {users.map((u) => {
                const isBusy = busyUserId === u.id;
                const isStoreOwner = u.role === 'admin_toko';
                return (
                  <tr key={`${u.id}-${u.username}`} className="text-zinc-800 dark:text-zinc-200">
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <span>{u.username}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            isStoreOwner
                              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                              : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                          }`}
                        >
                          {isStoreOwner ? 'Admin Toko' : 'Karyawan'}
                        </span>
                      </div>
                      <p className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                        {u.syncedToSheet ? 'Tersimpan di Sheet' : 'Belum sync'}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 text-[11px] text-zinc-600 dark:text-zinc-400">
                      <div>{u.email}</div>
                      <div className="font-mono tabular-nums">{u.whatsapp}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLES[u.status]}`}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      {isStoreOwner ? (
                        <span className="text-[11px] text-zinc-400">Pemilik Toko</span>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          {u.status !== 'Aktif' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleStatusChange(u, 'Aktif')}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                            >
                              <Check className="h-3 w-3" />
                              <span>Aktifkan</span>
                            </button>
                          )}
                          {u.status !== 'Menunggu' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleStatusChange(u, 'Menunggu')}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
                            >
                              <Clock className="h-3 w-3" />
                              <span>Tahan</span>
                            </button>
                          )}
                          {u.status !== 'Diblokir' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleStatusChange(u, 'Diblokir')}
                              className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-red-50 px-2 py-1 text-[10px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                            >
                              <Ban className="h-3 w-3" />
                              <span>Blokir</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
