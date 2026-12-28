import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  cancelEmployeeInvite,
  fetchStoreTeam,
  inviteEmployeeToStore,
  updateEmployeeMemberStatus,
  type DbMemberInvite,
  type DbStoreMember,
} from '../lib/firebaseDb';

interface PosStoreTeamCardProps {
  storeId: string;
  storeName: string;
  ownerUid: string;
}

export function PosStoreTeamCard({
  storeId,
  storeName,
  ownerUid,
}: PosStoreTeamCardProps) {
  const [members, setMembers] = useState<DbStoreMember[]>([]);
  const [invites, setInvites] = useState<DbMemberInvite[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [empEmail, setEmpEmail] = useState('');
  const [empName, setEmpName] = useState('');
  const [empWhatsapp, setEmpWhatsapp] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTeam = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchStoreTeam(storeId, ownerUid);
      setMembers(result.members);
      setInvites(result.invites);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat daftar karyawan.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [storeId, ownerUid]);

  useEffect(() => {
    void loadTeam();
  }, [loadTeam]);

  const handleInvite = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cleanEmail = empEmail.trim().toLowerCase();
    const cleanName = empName.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError('Masukkan alamat email Google karyawan yang valid.');
      return;
    }
    if (cleanName.length < 2) {
      setError('Masukkan nama karyawan minimal 2 karakter.');
      return;
    }

    setIsSaving(true);
    try {
      const created = await inviteEmployeeToStore({
        storeId,
        storeName,
        ownerUid,
        email: cleanEmail,
        displayName: cleanName,
        whatsapp: empWhatsapp.trim(),
      });
      setInvites((prev) => [created, ...prev]);
      setEmpEmail('');
      setEmpName('');
      setEmpWhatsapp('');
      setShowAddForm(false);
      setNotice(
        `Undangan dikirim ke ${cleanEmail}. Minta karyawan membuka aplikasi lalu klik "Masuk dengan Google" menggunakan email tersebut.`
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal menambahkan karyawan.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleMember = async (
    member: DbStoreMember,
    status: 'Aktif' | 'Diblokir'
  ) => {
    setBusyId(member.uid);
    setError(null);
    setNotice(null);
    try {
      await updateEmployeeMemberStatus(storeId, member.uid, status);
      setMembers((prev) =>
        prev.map((m) => (m.uid === member.uid ? { ...m, status } : m))
      );
      setNotice(`Status karyawan ${member.displayName} diubah menjadi ${status}.`);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal mengubah status karyawan.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelInvite = async (invite: DbMemberInvite) => {
    setBusyId(invite.id);
    setError(null);
    setNotice(null);
    try {
      await cancelEmployeeInvite(invite.id);
      setInvites((prev) => prev.filter((i) => i.id !== invite.id));
      setNotice(`Undangan untuk ${invite.email} dibatalkan.`);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Gagal membatalkan undangan.'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3.5 dark:border-zinc-800">
        <div className="flex items-center gap-2.5">
          <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <div>
            <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
              Karyawan Toko — {storeName} ({members.length})
            </h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Masukkan email Google karyawan, lalu pastikan Anda juga membagikan akses <strong>Editor</strong> pada file Google Sheets toko ke email tersebut.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors ${
              showAddForm
                ? 'border border-zinc-200 bg-white text-zinc-700 dark:border-zinc-700 dark:bg-[#18181B] dark:text-zinc-200'
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
            }`}
          >
            {showAddForm ? (
              <>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tutup</span>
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
            onClick={() => void loadTeam()}
            disabled={isLoading}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 hover:border-indigo-600 hover:text-indigo-600 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300"
          >
            <RefreshCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleInvite}
          className="space-y-3 rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/20"
          noValidate
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="invite-email"
                className="mb-1 block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Email Google Karyawan
              </label>
              <input
                id="invite-email"
                type="email"
                value={empEmail}
                onChange={(e) => setEmpEmail(e.target.value)}
                disabled={isSaving}
                placeholder="kasir@gmail.com"
                className="min-h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-950 focus:border-indigo-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
            <div>
              <label
                htmlFor="invite-name"
                className="mb-1 block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Nama Karyawan
              </label>
              <input
                id="invite-name"
                type="text"
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                disabled={isSaving}
                placeholder="Andi Saputra"
                className="min-h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-950 focus:border-indigo-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
            <div>
              <label
                htmlFor="invite-wa"
                className="mb-1 block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300"
              >
                Nomor WA (Opsional)
              </label>
              <input
                id="invite-wa"
                type="tel"
                value={empWhatsapp}
                onChange={(e) => setEmpWhatsapp(e.target.value)}
                disabled={isSaving}
                placeholder="081234567890"
                className="min-h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-xs text-zinc-950 focus:border-indigo-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-[#18181B] dark:text-zinc-200"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{isSaving ? 'Menyimpan...' : 'Undang Karyawan'}</span>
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

      {/* Active & Blocked Members */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <th className="py-2 pr-3 font-semibold">Nama</th>
              <th className="py-2 pr-3 font-semibold">Email Google</th>
              <th className="py-2 pr-3 font-semibold">Status</th>
              <th className="py-2 text-right font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {members.map((m) => {
              const isBusy = busyId === m.uid;
              return (
                <tr key={m.uid} className="text-zinc-800 dark:text-zinc-200">
                  <td className="py-2.5 pr-3">
                    <span className="font-semibold">{m.displayName}</span>{' '}
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {m.role === 'admin_toko' ? 'Pemilik' : 'Karyawan'}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-zinc-600 dark:text-zinc-400">
                    {m.email}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        m.status === 'Aktif'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                      }`}
                    >
                      {m.status}
                    </span>
                  </td>
                  <td className="py-2.5 text-right">
                    {m.role === 'admin_toko' ? (
                      <span className="text-[11px] text-zinc-400">Admin Toko</span>
                    ) : m.status === 'Aktif' ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleMember(m, 'Diblokir')}
                        className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-red-50 px-2 py-1 text-[10px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                      >
                        <Ban className="h-3 w-3" />
                        <span>Blokir</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleMember(m, 'Aktif')}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                      >
                        <Check className="h-3 w-3" />
                        <span>Aktifkan</span>
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pending Email Invites */}
      {invites.length > 0 && (
        <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <p className="mb-2 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            Menunggu Login Pertama ({invites.length})
          </p>
          <div className="space-y-1.5">
            {invites.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 text-xs dark:border-zinc-800 dark:bg-[#09090B]"
              >
                <div>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {inv.displayName}
                  </span>{' '}
                  <span className="text-zinc-500 dark:text-zinc-400">
                    ({inv.email})
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busyId === inv.id}
                  onClick={() => void handleCancelInvite(inv)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Batal</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
