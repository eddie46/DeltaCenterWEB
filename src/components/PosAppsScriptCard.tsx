import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Clock,
  CloudUpload,
  Code2,
  Copy,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  fetchAppsScriptConfig,
  fetchRegisteredUsers,
  syncPosToAppsScript,
  updateApprovalPolicy,
  updateAppsScriptConfig,
  updateUserAccess,
  type AppsScriptConfigInfo,
  type RegisteredUserSummary,
} from '../lib/adminAuth';
import type {
  AccountStatus,
  IntakeRecord,
  PurchaseOrder,
  SavedTransaction,
  StockItem,
  UserRole,
} from '../types/pos';

interface PosAppsScriptCardProps {
  intakeRecords: IntakeRecord[];
  transactions: SavedTransaction[];
  stockItems: StockItem[];
  purchaseOrders: PurchaseOrder[];
}

const APPS_SCRIPT_TEMPLATE = `function safeCell(value) {
  var str = value == null ? '' : String(value);
  return /^[=+\\-@]/.test(str) ? "'" + str : str;
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function safeEquals(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  var diff = sa.length ^ sb.length;
  var len = Math.max(sa.length, sb.length);
  for (var i = 0; i < len; i++) {
    diff |= (sa.charCodeAt(i % (sa.length || 1)) || 0) ^ (sb.charCodeAt(i % (sb.length || 1)) || 0);
  }
  return diff === 0 && sa.length > 0;
}

function doGet() {
  return jsonOut({ ok: true, service: 'Delta Center POS' });
}

function ensureUserSheet(ss) {
  var sheet = ss.getSheetByName('Pengguna') || ss.insertSheet('Pengguna');
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, 9).setValues([
      ['ID','Username','Email','No WA','Cabang','Role','Status','Terdaftar','Password Hash']
    ]);
  }
  return sheet;
}

function readUsers(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, 9).getValues();
  return values
    .filter(function(r) { return String(r[1] || '').trim() !== ''; })
    .map(function(r) {
      return {
        id: String(r[0] || ''),
        username: String(r[1] || ''),
        email: String(r[2] || ''),
        whatsapp: String(r[3] || ''),
        branch: String(r[4] || 'Cabang Utama'),
        role: String(r[5] || 'pengguna'),
        status: String(r[6] || 'Menunggu'),
        createdAt: String(r[7] || ''),
        passwordHash: String(r[8] || '')
      };
    });
}

function doPost(e) {
  var body = JSON.parse((e.postData && e.postData.contents) || '{}');
  var expectedSecret = PropertiesService.getScriptProperties().getProperty('APPS_SCRIPT_SECRET') || '';
  if (!expectedSecret) {
    return jsonOut({ ok: false, error: 'APPS_SCRIPT_SECRET belum diatur di Project Settings → Script Properties.' });
  }
  var providedSecret = typeof body.secret === 'string' ? body.secret : '';
  if (!safeEquals(providedSecret, expectedSecret)) {
    return jsonOut({ ok: false, error: 'Unauthorized: APPS_SCRIPT_SECRET tidak cocok.' });
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  function writeSheet(name, headers, rows) {
    var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
    sheet.clearContents();
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    if (rows.length > 0) {
      sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
    }
  }

  // 1. Pendaftaran pengguna baru (default Status: Menunggu / sesuai pengaturan Admin)
  if (body.action === 'register_user' && body.user) {
    var u = body.user;
    var userSheet = ensureUserSheet(ss);
    userSheet.appendRow([
      safeCell(u.id),
      safeCell(u.username),
      safeCell(u.email),
      safeCell(u.whatsapp),
      safeCell(u.branch || 'Cabang Utama'),
      safeCell(u.role || 'pengguna'),
      safeCell(u.status || 'Menunggu'),
      safeCell(u.createdAt),
      safeCell(u.passwordHash)
    ]);
    return jsonOut({ ok: true, action: 'register_user', id: u.id });
  }

  // 2. Ambil daftar semua pengguna untuk panel Admin
  if (body.action === 'list_users') {
    var listSheet = ensureUserSheet(ss);
    var safeList = readUsers(listSheet).map(function(u) {
      return {
        id: u.id, username: u.username, email: u.email,
        whatsapp: u.whatsapp, branch: u.branch, role: u.role,
        status: u.status, createdAt: u.createdAt
      };
    });
    return jsonOut({ ok: true, users: safeList });
  }

  // 3. Cek 1 akun saat login (mengikuti kolom Status & Cabang terbaru di Sheet)
  if (body.action === 'find_user' && body.identifier) {
    var q = String(body.identifier).trim().toLowerCase();
    var findSheet = ensureUserSheet(ss);
    var found = readUsers(findSheet).filter(function(u) {
      return u.username.toLowerCase() === q || u.email.toLowerCase() === q;
    })[0] || null;
    return jsonOut({ ok: true, user: found });
  }

  // 4. Setujui / Blokir / Ubah Role / Pindah Cabang pengguna dari panel Admin
  if (body.action === 'update_user_status') {
    var updSheet = ensureUserSheet(ss);
    var lastRow = updSheet.getLastRow();
    var targetId = String(body.id || '').trim();
    var targetUser = String(body.username || '').trim().toLowerCase();
    var updated = false;
    if (lastRow >= 2) {
      var rows = updSheet.getRange(2, 1, lastRow - 1, 9).getValues();
      for (var i = 0; i < rows.length; i++) {
        var rowId = String(rows[i][0] || '').trim();
        var rowUser = String(rows[i][1] || '').trim().toLowerCase();
        if ((targetId && rowId === targetId) || (targetUser && rowUser === targetUser)) {
          if (body.status) updSheet.getRange(i + 2, 7).setValue(safeCell(body.status));
          if (body.role) updSheet.getRange(i + 2, 6).setValue(safeCell(body.role));
          if (body.branch) updSheet.getRange(i + 2, 5).setValue(safeCell(body.branch));
          updated = true;
          break;
        }
      }
    }
    return jsonOut({ ok: updated, updated: updated });
  }

  // 5. Sinkronisasi penuh seluruh data POS + daftar Pengguna
  var syncBranch = safeCell(body.branch || 'Pusat (Super Admin)');
  writeSheet('Penerimaan',
    ['ID','Cabang','No Servis','Tanggal','Pelanggan','HP','Jenis','Tipe','IMEI/SN','Keluhan','Status'],
    (body.intakes || []).map(function(r) {
      return [r.id, syncBranch, r.ticketNo, r.receivedAt, r.customerName, r.customerPhone, r.deviceKind, r.deviceModel, r.serialOrImei, r.complaint, r.status].map(safeCell);
    })
  );

  writeSheet('Stok',
    ['ID','Cabang','SKU','Nama','Kategori','Modal','Jual','Stok','Min Stok'],
    (body.stocks || []).map(function(s) {
      return [s.id, syncBranch, s.sku, s.name, s.category, s.buyPrice, s.sellPrice, s.quantity, s.minStock].map(safeCell);
    })
  );

  writeSheet('Purchase Order',
    ['ID','Cabang','No PO','Tanggal','Supplier','HP Supplier','Est Datang','Status','Total','Catatan'],
    (body.purchaseOrders || []).map(function(p) {
      return [p.id, syncBranch, p.poNumber, p.createdAt, p.supplierName, p.supplierPhone, p.expectedDate, p.status, p.totalCost, p.notes].map(safeCell);
    })
  );

  writeSheet('Transaksi',
    ['ID','Cabang','No Nota','Tanggal','Pelanggan','Total','Dibayar','Sisa','Metode','Status'],
    (body.transactions || []).map(function(t) {
      return [t.id, syncBranch, t.invoiceNo, t.createdAt, t.customerName, t.total, t.paidAmount, t.remainingBalance, t.paymentMethod, t.paymentStatus].map(safeCell);
    })
  );

  writeSheet('Pengguna',
    ['ID','Username','Email','No WA','Cabang','Role','Status','Terdaftar','Password Hash'],
    (body.users || []).map(function(u) {
      return [u.id, u.username, u.email, u.whatsapp, u.branch || 'Cabang Utama', u.role, u.status, u.createdAt, u.passwordHash].map(safeCell);
    })
  );

  return jsonOut({ ok: true, syncedAt: new Date().toISOString() });
}`;

const STATUS_STYLES: Record<AccountStatus, string> = {
  Aktif: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  Menunggu: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  Diblokir: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300',
};

const ROLE_META: Record<UserRole, { label: string; badgeClass: string }> = {
  super_admin: {
    label: 'Super Admin',
    badgeClass: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
  },
  admin_toko: {
    label: 'Admin Toko',
    badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  pengguna: {
    label: 'Pengguna',
    badgeClass: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
  },
};

export function PosAppsScriptCard({
  intakeRecords,
  transactions,
  stockItems,
  purchaseOrders,
}: PosAppsScriptCardProps) {
  const [config, setConfig] = useState<AppsScriptConfigInfo | null>(null);
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUserSummary[]>([]);
  const [requireApproval, setRequireApproval] = useState(true);
  const [loadedFromSheet, setLoadedFromSheet] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [isUpdatingPolicy, setIsUpdatingPolicy] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [userNotice, setUserNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCode, setShowCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const loadUsers = useCallback(async () => {
    setIsLoadingUsers(true);
    try {
      const result = await fetchRegisteredUsers();
      setRegisteredUsers(result.users);
      setRequireApproval(result.requireApproval);
      setLoadedFromSheet(result.loadedFromSheet);
    } catch {
      // Abaikan sementara jika gagal memuat
    } finally {
      setIsLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchAppsScriptConfig()
      .then((info) => {
        if (active) setConfig(info);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Gagal memuat konfigurasi Google Apps Script.'
          );
        }
      })
      .finally(() => {
        if (active) setIsLoadingConfig(false);
      });
    void loadUsers();
    return () => {
      active = false;
    };
  }, [loadUsers]);

  const handleSaveUrl = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsSaving(true);
    try {
      const updated = await updateAppsScriptConfig(urlInput.trim());
      setConfig(updated);
      setUrlInput('');
      setNotice(
        'URL Google Apps Script tersimpan! Klik "Kirim Data ke Sheets" sekarang untuk membuat tab Pengguna, Penerimaan, Stok, Purchase Order, dan Transaksi.'
      );
      await loadUsers();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan URL Google Apps Script.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSync = async () => {
    setError(null);
    setNotice(null);
    setIsSyncing(true);
    try {
      const result = await syncPosToAppsScript({
        branch: 'Pusat (Super Admin)',
        intakes: intakeRecords,
        transactions,
        stocks: stockItems,
        purchaseOrders,
      });
      await loadUsers();
      const timeStr = new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(result.syncedAt));
      setNotice(
        `Berhasil sinkronisasi ke Google Sheets pada pukul ${timeStr} (${intakeRecords.length} service, ${stockItems.length} stok, ${purchaseOrders.length} PO, ${transactions.length} nota, ${result.userCount ?? registeredUsers.length} akun).`
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim data ke Google Sheets.'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleToggleApproval = async () => {
    setIsUpdatingPolicy(true);
    setUserNotice(null);
    try {
      const next = !requireApproval;
      const res = await updateApprovalPolicy(next);
      setRequireApproval(res.requireApproval);
      setUserNotice(
        res.requireApproval
          ? 'Pendaftaran toko baru kini berstatus Menunggu hingga disetujui Super Admin.'
          : 'Pendaftaran toko baru kini langsung berstatus Aktif tanpa persetujuan manual.'
      );
    } catch (err: unknown) {
      setUserNotice(
        err instanceof Error ? err.message : 'Gagal memperbarui aturan persetujuan.'
      );
    } finally {
      setIsUpdatingPolicy(false);
    }
  };

  const handleChangeUserStatus = async (
    user: RegisteredUserSummary,
    status: AccountStatus
  ) => {
    setBusyUserId(user.id);
    setUserNotice(null);
    try {
      const res = await updateUserAccess({
        id: user.id,
        username: user.username,
        status,
      });
      setRegisteredUsers((prev) =>
        prev.map((u) =>
          u.id === user.id
            ? { ...u, status, syncedToSheet: res.syncedToSheet || u.syncedToSheet }
            : u
        )
      );
      setUserNotice(res.notice);
    } catch (err: unknown) {
      setUserNotice(
        err instanceof Error ? err.message : 'Gagal mengubah status pengguna.'
      );
    } finally {
      setBusyUserId(null);
    }
  };

  const handleChangeUserRole = async (
    user: RegisteredUserSummary,
    role: Exclude<UserRole, 'super_admin'>
  ) => {
    setBusyUserId(user.id);
    setUserNotice(null);
    try {
      const res = await updateUserAccess({
        id: user.id,
        username: user.username,
        role,
      });
      setRegisteredUsers((prev) =>
        prev.map((u) =>
          u.id === user.id
            ? { ...u, role, syncedToSheet: res.syncedToSheet || u.syncedToSheet }
            : u
        )
      );
      setUserNotice(res.notice);
    } catch (err: unknown) {
      setUserNotice(
        err instanceof Error ? err.message : 'Gagal mengubah peran pengguna.'
      );
    } finally {
      setBusyUserId(null);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Abaikan jika clipboard dibatasi
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-[#FAFAFA] text-emerald-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-emerald-400">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-950 dark:text-zinc-50">
                Google Sheets Web App (Apps Script)
              </h3>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                {isLoadingConfig
                  ? 'Memeriksa status koneksi...'
                  : config?.configured
                    ? `Terhubung via ${config.source === 'env' ? 'Secrets server' : 'sesi admin'} (${config.maskedUrl}).`
                    : 'Belum ada URL Web App yang diatur. Tempel URL /exec Anda atau atur GOOGLE_APPS_SCRIPT_URL di Secrets.'}
              </p>
              {!isLoadingConfig && (
                <p
                  className={`mt-1 text-[11px] font-medium ${
                    config?.secretConfigured
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {config?.secretConfigured
                    ? 'Kunci rahasia APPS_SCRIPT_SECRET aktif.'
                    : 'Disarankan: tambahkan APPS_SCRIPT_SECRET di Secrets & Script Properties Apps Script agar sheet terkunci dari akses luar.'}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSync}
            disabled={isSyncing || !config?.configured}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSyncing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isSyncing ? 'Mengirim...' : 'Kirim Data ke Sheets'}</span>
          </button>
        </div>

        <form onSubmit={handleSaveUrl} className="flex flex-col gap-2.5 sm:flex-row">
          <label htmlFor="gas-url-input" className="sr-only">
            URL Google Apps Script Web App
          </label>
          <input
            id="gas-url-input"
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://script.google.com/macros/s/.../exec"
            className="min-h-10 flex-1 rounded-lg border border-zinc-200 bg-[#FAFAFA] px-3 py-2 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 focus:outline-none dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-100"
          />
          <button
            type="submit"
            disabled={isSaving || !urlInput.trim()}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:border-blue-600 hover:text-blue-600 disabled:opacity-50 dark:border-zinc-700 dark:bg-[#18181B] dark:text-zinc-100"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isSaving ? 'Menyimpan...' : 'Simpan URL'}</span>
          </button>
        </form>

        {notice && (
          <p className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            {error}
          </p>
        )}

        <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowCode((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 transition-colors hover:text-blue-600 dark:text-zinc-400 dark:hover:text-blue-400"
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {showCode
                  ? 'Sembunyikan kode Apps Script'
                  : 'Lihat kode Google Apps Script terbaru (3 Role, Persetujuan, Blokir & Cabang)'}
              </span>
            </button>

            {showCode && (
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:border-blue-600 hover:text-blue-600 dark:border-zinc-700 dark:text-zinc-300"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-500" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Salin Kode</span>
                  </>
                )}
              </button>
            )}
          </div>

          {showCode && (
            <pre className="mt-3 max-h-64 overflow-auto rounded-xl border border-zinc-200 bg-[#FAFAFA] p-3 font-mono text-[11px] leading-relaxed text-zinc-800 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-200">
              <code>{APPS_SCRIPT_TEMPLATE}</code>
            </pre>
          )}
        </div>
      </div>

      {/* Admin Provider Panel: Approve / Block / Branch Management */}
      <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-[#111114]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3.5 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <Users className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <div>
              <h3 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                Kelola Pengguna &amp; Cabang ({registeredUsers.length})
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {loadedFromSheet
                  ? 'Membaca langsung dari kolom Status & Cabang di Google Sheet.'
                  : 'Setujui atau blokir akun di bawah; perubahan otomatis dikirim ke Google Sheet.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleToggleApproval()}
              disabled={isUpdatingPolicy}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                requireApproval
                  ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
              }`}
            >
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              <span>
                {requireApproval ? 'Wajib Persetujuan Admin' : 'Auto-Aktif'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void loadUsers()}
              disabled={isLoadingUsers}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition-colors hover:border-blue-600 hover:text-blue-600 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300"
            >
              <RefreshCw className={`h-3 w-3 ${isLoadingUsers ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>

        {userNotice && (
          <p className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{userNotice}</span>
          </p>
        )}

        {registeredUsers.length === 0 ? (
          <p className="py-2 text-xs text-zinc-500 dark:text-zinc-400">
            Belum ada pengguna yang terdaftar.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2 pr-3 font-semibold">Akun</th>
                  <th className="py-2 pr-3 font-semibold">Role</th>
                  <th className="py-2 pr-3 font-semibold">Cabang / Konter</th>
                  <th className="py-2 pr-3 font-semibold">Kontak</th>
                  <th className="py-2 pr-3 font-semibold">Status Login</th>
                  <th className="py-2 text-right font-semibold">Aksi Super Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {registeredUsers.map((u) => {
                  const isBusy = busyUserId === u.id;
                  const roleMeta = ROLE_META[u.role] ?? ROLE_META.pengguna;
                  return (
                    <tr key={`${u.id}-${u.username}`} className="text-zinc-800 dark:text-zinc-200">
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <span>{u.username}</span>
                        </div>
                        <p className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                          {u.syncedToSheet ? 'Tersimpan di Sheet' : 'Belum sync'}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3">
                        {u.role === 'super_admin' ? (
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}
                          >
                            {roleMeta.label}
                          </span>
                        ) : (
                          <select
                            aria-label={`Ubah role untuk ${u.username}`}
                            disabled={isBusy}
                            value={u.role === 'admin_toko' ? 'admin_toko' : 'pengguna'}
                            onChange={(e) =>
                              void handleChangeUserRole(
                                u,
                                e.target.value as Exclude<UserRole, 'super_admin'>
                              )
                            }
                            className="rounded-md border border-zinc-200 bg-[#FAFAFA] px-2 py-1 text-[11px] font-semibold text-zinc-800 focus:border-blue-600 focus:outline-none disabled:opacity-50 dark:border-zinc-700 dark:bg-[#09090B] dark:text-zinc-200"
                          >
                            <option value="pengguna">Pengguna</option>
                            <option value="admin_toko">Admin Toko</option>
                          </select>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-medium">{u.branch}</td>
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
                        {u.role === 'super_admin' ? (
                          <span className="text-[11px] text-zinc-400">Pembuat Web</span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {u.status !== 'Aktif' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleChangeUserStatus(u, 'Aktif')}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                              >
                                <Check className="h-3 w-3" />
                                <span>Setujui</span>
                              </button>
                            )}
                            {u.status !== 'Menunggu' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleChangeUserStatus(u, 'Menunggu')}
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
                                onClick={() => void handleChangeUserStatus(u, 'Diblokir')}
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
    </div>
  );
}
