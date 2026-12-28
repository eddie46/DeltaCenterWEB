import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral signing secret fallback keeps sessions working in preview without exposing secrets in .env.example
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

type UserRole = 'super_admin' | 'admin_toko' | 'pengguna';
type AccountStatus = 'Menunggu' | 'Aktif' | 'Diblokir';

interface StoredCredential {
  username: string;
  salt: string;
  hash: string;
}

interface RegisteredUserRecord {
  id: string;
  username: string;
  email: string;
  whatsapp: string;
  branch: string;
  role: Exclude<UserRole, 'super_admin'>;
  status: AccountStatus;
  createdAt: string;
  salt: string;
  hash: string;
  syncedToSheet: boolean;
}

interface RemoteSheetUserRow {
  id?: unknown;
  username?: unknown;
  email?: unknown;
  whatsapp?: unknown;
  branch?: unknown;
  role?: unknown;
  status?: unknown;
  createdAt?: unknown;
  passwordHash?: unknown;
}

interface SessionPayload {
  sub: string;
  role: UserRole;
  email?: string;
  whatsapp?: string;
  branch?: string;
  iat: number;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authSession?: SessionPayload;
}

// In-memory first-run credential hash (never persisted as plaintext; overridden whenever process.env.ADMIN_PASSWORD is set)
let claimedAdminCredential: StoredCredential | null = null;
let claimedAdminCreatedAt: string | null = null;
let adminSyncedToSheet = false;
const serverStartedAt = new Date().toISOString();
// Provider-level approval policy: when true, new user registrations start as 'Menunggu' until approved in Admin panel or Google Sheet
let requireAdminApproval = true;
// In-memory user directory mirror (authoritative status/branch is read from Google Sheet when GOOGLE_APPS_SCRIPT_URL is configured)
const registeredUsers: RegisteredUserRecord[] = [];
// In-memory runtime Apps Script URL override set by authenticated admin (overridden whenever process.env.GOOGLE_APPS_SCRIPT_URL is set)
let runtimeAppsScriptUrl: string | null = null;

// Basic per-IP sliding window rate limiter for auth endpoints
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 10;
const authAttemptMap = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const attempts = (authAttemptMap.get(ip) ?? []).filter(
    (ts) => now - ts < AUTH_WINDOW_MS
  );
  authAttemptMap.set(ip, attempts);
  return attempts.length >= AUTH_MAX_ATTEMPTS;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const attempts = (authAttemptMap.get(ip) ?? []).filter(
    (ts) => now - ts < AUTH_WINDOW_MS
  );
  attempts.push(now);
  authAttemptMap.set(ip, attempts);
}

function clearAttempts(ip: string): void {
  authAttemptMap.delete(ip);
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function parseStoredDigest(raw: unknown): { salt: string; hash: string } | null {
  if (typeof raw !== 'string') return null;
  const parts = raw.trim().split(':');
  if (parts.length !== 2) return null;
  const [salt, hash] = parts;
  if (!/^[a-fA-F0-9]{32}$/.test(salt) || !/^[a-fA-F0-9]{128}$/.test(hash)) {
    return null;
  }
  return { salt, hash };
}

function normalizeUserRole(raw: unknown): UserRole {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (value === 'super_admin' || value === 'superadmin' || value === 'admin') {
    return 'super_admin';
  }
  if (
    value === 'admin_toko' ||
    value === 'admintoko' ||
    value === 'store_admin' ||
    value === 'owner_toko'
  ) {
    return 'admin_toko';
  }
  return 'pengguna';
}

function normalizeAccountStatus(raw: unknown): AccountStatus {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (value === 'aktif' || value === 'active' || value === 'approved') return 'Aktif';
  if (value === 'diblokir' || value === 'blocked' || value === 'nonaktif' || value === 'suspended') {
    return 'Diblokir';
  }
  return 'Menunggu';
}

function sanitizeBranchName(raw: unknown): string {
  const text = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  return text.slice(0, 60);
}

function isReservedBranchName(branch: string): boolean {
  const lower = branch.trim().toLowerCase();
  return (
    lower === 'pusat (super admin)' ||
    lower === 'pusat (admin)' ||
    lower === 'super admin'
  );
}

function normalizeWhatsapp(rawWa: string): string | null {
  const cleanedWa = rawWa.replace(/[\s\-()]/g, '');
  if (!/^\+?[0-9]{8,16}$/.test(cleanedWa)) return null;
  if (cleanedWa.startsWith('0')) return `62${cleanedWa.slice(1)}`;
  if (cleanedWa.startsWith('+')) return cleanedWa.slice(1);
  return cleanedWa;
}

function verifySecretString(input: string, expected: string): boolean {
  const a = Buffer.from(input, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function verifyPasswordHash(password: string, cred: StoredCredential): boolean {
  const derived = crypto.scryptSync(password, cred.salt, 64);
  const expected = Buffer.from(cred.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function getEnvAdminCredentials(): { username: string; password: string } | null {
  const envUser = process.env.ADMIN_USERNAME?.trim() ?? '';
  const envPass = process.env.ADMIN_PASSWORD ?? '';
  if (envUser.length > 0 && envPass.length > 0) {
    return { username: envUser, password: envPass };
  }
  return null;
}

function isAppsScriptUrlValid(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname !== 'script.google.com') return false;
    if (parsed.port && parsed.port !== '443') return false;
    if (parsed.username || parsed.password) return false;
    return /^\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(parsed.pathname);
  } catch {
    return false;
  }
}

function isAllowedRedirectTarget(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.port && parsed.port !== '443') return false;
    if (parsed.username || parsed.password) return false;
    return (
      parsed.hostname === 'script.google.com' ||
      parsed.hostname === 'script.googleusercontent.com'
    );
  } catch {
    return false;
  }
}

function getEffectiveAppsScriptUrl(): { url: string | null; source: 'env' | 'runtime' | 'none' } {
  const envUrl = process.env.GOOGLE_APPS_SCRIPT_URL?.trim() ?? '';
  if (envUrl && isAppsScriptUrlValid(envUrl)) {
    return { url: envUrl, source: 'env' };
  }
  if (runtimeAppsScriptUrl && isAppsScriptUrlValid(runtimeAppsScriptUrl)) {
    return { url: runtimeAppsScriptUrl, source: 'runtime' };
  }
  return { url: null, source: 'none' };
}

function getAppsScriptSecret(): string | null {
  const secret = process.env.APPS_SCRIPT_SECRET?.trim() ?? '';
  return secret.length > 0 ? secret : null;
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const padLen = (4 - (input.length % 4)) % 4;
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  return Buffer.from(normalized, 'base64').toString('utf8');
}

function signSessionToken(params: {
  username: string;
  role: UserRole;
  email?: string;
  whatsapp?: string;
  branch?: string;
}): { token: string; expiresAt: number } {
  const now = Date.now();
  const payload: SessionPayload = {
    sub: params.username,
    role: params.role,
    ...(params.email ? { email: params.email } : {}),
    ...(params.whatsapp ? { whatsapp: params.whatsapp } : {}),
    ...(params.branch ? { branch: params.branch } : {}),
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return { token: `${encoded}.${sig}`, expiresAt: payload.exp };
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(encoded)) as Partial<SessionPayload>;
    if (
      typeof parsed.sub !== 'string' ||
      (parsed.role !== 'super_admin' &&
        parsed.role !== 'admin_toko' &&
        parsed.role !== 'pengguna') ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return parsed as SessionPayload;
  } catch {
    return null;
  }
}

function parseBearerSession(req: AuthenticatedRequest): SessionPayload | null {
  const header = req.headers.authorization ?? '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return verifySessionToken(token);
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const payload = parseBearerSession(req);
  if (!payload) {
    res.status(401).json({ error: 'Sesi login tidak ditemukan atau telah berakhir. Silakan masuk ulang.' });
    return;
  }
  req.authSession = payload;
  next();
}

function requireSuperAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const payload = parseBearerSession(req);
  if (!payload) {
    res.status(401).json({ error: 'Sesi super admin tidak ditemukan. Silakan login terlebih dahulu.' });
    return;
  }
  if (payload.role !== 'super_admin') {
    res.status(403).json({ error: 'Akses ini hanya tersedia untuk Admin Pembuat Web (super_admin).' });
    return;
  }
  req.authSession = payload;
  next();
}

function requireManagerAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const payload = parseBearerSession(req);
  if (!payload) {
    res.status(401).json({ error: 'Sesi login tidak ditemukan. Silakan login terlebih dahulu.' });
    return;
  }
  if (payload.role !== 'super_admin' && payload.role !== 'admin_toko') {
    res.status(403).json({ error: 'Akses ini hanya tersedia untuk super_admin atau admin_toko.' });
    return;
  }
  req.authSession = payload;
  next();
}

async function postToAppsScript(
  targetUrl: string,
  payload: Record<string, unknown>
): Promise<{ status: number; bodyText: string; data: unknown }> {
  const appSecret = getAppsScriptSecret();
  const bodyPayload = appSecret ? { ...payload, secret: appSecret } : payload;
  const bodyString = JSON.stringify(bodyPayload);
  let currentUrl = targetUrl;
  let method: 'POST' | 'GET' = 'POST';

  for (let hop = 0; hop < 3; hop += 1) {
    const res = await fetch(currentUrl, {
      method,
      redirect: 'manual',
      headers:
        method === 'POST'
          ? { 'Content-Type': 'application/json' }
          : undefined,
      body: method === 'POST' ? bodyString : undefined,
      signal: AbortSignal.timeout(15000),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error('Google Apps Script mengembalikan redirect tanpa alamat tujuan.');
      }
      const nextUrl = new URL(location, currentUrl).toString();
      if (!isAllowedRedirectTarget(nextUrl)) {
        throw new Error('Alamat redirect dari Google Apps Script tidak diizinkan.');
      }
      currentUrl = nextUrl;
      method = 'GET';
      continue;
    }

    const bodyText = await res.text();
    let data: unknown = null;
    try {
      data = JSON.parse(bodyText);
    } catch {
      data = null;
    }
    return { status: res.status, bodyText, data };
  }

  throw new Error('Terlalu banyak redirect dari Google Apps Script.');
}

function isAppsScriptErrorHtml(bodyText: string): boolean {
  return (
    bodyText.includes('Script function not found: doPost') ||
    bodyText.includes('<title>Error</title>')
  );
}

async function fetchSheetUsers(scriptUrl: string): Promise<RemoteSheetUserRow[] | null> {
  try {
    const result = await postToAppsScript(scriptUrl, { action: 'list_users' });
    const remote =
      typeof result.data === 'object' && result.data !== null
        ? (result.data as { ok?: unknown; users?: unknown })
        : null;
    if (
      result.status >= 200 &&
      result.status < 400 &&
      !isAppsScriptErrorHtml(result.bodyText) &&
      Array.isArray(remote?.users)
    ) {
      return remote.users as RemoteSheetUserRow[];
    }
  } catch {
    // Fall back to in-memory mirror when Google Sheet is unreachable
  }
  return null;
}

function buildAdminDirectoryRow(): {
  id: string;
  username: string;
  email: string;
  whatsapp: string;
  branch: string;
  role: 'super_admin';
  status: 'Aktif';
  createdAt: string;
  syncedToSheet: boolean;
  passwordHash: string;
} | null {
  const envCreds = getEnvAdminCredentials();
  if (envCreds) {
    return {
      id: 'admin-primary',
      username: envCreds.username,
      email: '-',
      whatsapp: '-',
      branch: 'Pusat (Super Admin)',
      role: 'super_admin',
      status: 'Aktif',
      createdAt: serverStartedAt,
      syncedToSheet: adminSyncedToSheet,
      // Never send plaintext process.env.ADMIN_PASSWORD to Google Sheet
      passwordHash: '(dikelola di Secrets server)',
    };
  }
  if (claimedAdminCredential) {
    return {
      id: 'admin-primary',
      username: claimedAdminCredential.username,
      email: '-',
      whatsapp: '-',
      branch: 'Pusat (Super Admin)',
      role: 'super_admin',
      status: 'Aktif',
      createdAt: claimedAdminCreatedAt ?? serverStartedAt,
      syncedToSheet: adminSyncedToSheet,
      passwordHash: `${claimedAdminCredential.salt}:${claimedAdminCredential.hash}`,
    };
  }
  return null;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Public auth status (never leaks username, password, or full Apps Script URL)
  app.get('/api/auth/status', (_req, res) => {
    const envCreds = getEnvAdminCredentials();
    const configured = Boolean(envCreds || claimedAdminCredential);
    const scriptInfo = getEffectiveAppsScriptUrl();
    res.json({
      configured,
      needsSetup: !configured,
      source: envCreds ? 'env' : claimedAdminCredential ? 'setup' : 'none',
      appsScriptConfigured: Boolean(scriptInfo.url),
      requireApproval: requireAdminApproval,
    });
  });

  // Super Admin toggle for whether new signups require approval ('Menunggu') or auto-activate ('Aktif')
  app.put('/api/auth/approval-policy', requireSuperAdminAuth, (req, res) => {
    if (typeof req.body?.requireApproval !== 'boolean') {
      res.status(400).json({ error: 'Nilai requireApproval harus boolean.' });
      return;
    }
    requireAdminApproval = req.body.requireApproval;
    res.json({ requireApproval: requireAdminApproval });
  });

  // One-time first-run admin setup when ADMIN_USERNAME/ADMIN_PASSWORD env vars are unset
  app.post('/api/auth/setup', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.',
      });
      return;
    }

    if (getEnvAdminCredentials() || claimedAdminCredential) {
      res.status(409).json({
        error: 'Akun admin sudah dikonfigurasi. Silakan masuk melalui halaman Login Admin.',
      });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (username.length < 3 || username.length > 64) {
      res.status(400).json({
        error: 'Username admin harus terdiri dari 3 hingga 64 karakter.',
      });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        error: 'Password admin harus terdiri dari 6 hingga 128 karakter.',
      });
      return;
    }

    const hashed = hashPassword(password);
    const nowIso = new Date().toISOString();
    claimedAdminCredential = {
      username,
      salt: hashed.salt,
      hash: hashed.hash,
    };
    claimedAdminCreatedAt = nowIso;
    adminSyncedToSheet = false;

    const scriptInfo = getEffectiveAppsScriptUrl();
    if (scriptInfo.url) {
      try {
        const result = await postToAppsScript(scriptInfo.url, {
          action: 'register_user',
          syncedAt: nowIso,
          user: {
            id: 'admin-primary',
            username,
            email: '-',
            whatsapp: '-',
            branch: 'Pusat (Super Admin)',
            role: 'super_admin',
            status: 'Aktif',
            createdAt: nowIso,
            passwordHash: `${hashed.salt}:${hashed.hash}`,
          },
        });
        if (result.status >= 200 && result.status < 400 && !isAppsScriptErrorHtml(result.bodyText)) {
          adminSyncedToSheet = true;
        }
      } catch {
        // Tetap izinkan login admin; dapat disinkronkan ulang di Pengaturan
      }
    }

    clearAttempts(clientIp);
    const session = signSessionToken({
      username,
      role: 'super_admin',
      branch: 'Pusat (Super Admin)',
    });
    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      syncedToSheet: adminSyncedToSheet,
      user: {
        username,
        displayName: username,
        branch: 'Pusat (Super Admin)',
        role: 'super_admin',
        status: 'Aktif',
      },
    });
  });

  // Public store signup (creates an 'admin_toko' owner account for their own store/branch)
  app.post('/api/auth/register', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan pendaftaran. Coba lagi beberapa menit lagi.',
      });
      return;
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawWa = typeof req.body?.whatsapp === 'string' ? req.body.whatsapp.trim() : '';
    const branch = sanitizeBranchName(req.body?.branch);

    if (!/^[a-zA-Z0-9._-]{3,40}$/.test(rawUsername)) {
      res.status(400).json({
        error: 'Username harus 3–40 karakter (huruf, angka, titik, garis bawah, atau strip).',
      });
      return;
    }
    if (branch.length < 2) {
      res.status(400).json({
        error: 'Nama toko / konter harus diisi minimal 2 karakter.',
      });
      return;
    }
    if (isReservedBranchName(branch)) {
      res.status(400).json({
        error: 'Nama toko / konter tersebut dicadangkan untuk sistem pusat. Gunakan nama toko Anda sendiri.',
      });
      return;
    }
    if (rawPassword.length < 6 || rawPassword.length > 128) {
      res.status(400).json({
        error: 'Password harus terdiri dari 6 hingga 128 karakter.',
      });
      return;
    }
    if (rawEmail.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawEmail)) {
      res.status(400).json({
        error: 'Masukkan alamat email yang valid.',
      });
      return;
    }

    const normalizedWa = normalizeWhatsapp(rawWa);
    if (!normalizedWa) {
      res.status(400).json({
        error: 'Nomor WhatsApp harus berisi 8–16 digit angka (contoh: 081234567890).',
      });
      return;
    }

    const envCreds = getEnvAdminCredentials();
    const lowerUser = rawUsername.toLowerCase();
    const lowerBranch = branch.toLowerCase();
    const isAdminCollision =
      (envCreds && envCreds.username.toLowerCase() === lowerUser) ||
      (claimedAdminCredential && claimedAdminCredential.username.toLowerCase() === lowerUser);

    const scriptInfo = getEffectiveAppsScriptUrl();
    const remoteUsers = scriptInfo.url ? await fetchSheetUsers(scriptInfo.url) : null;

    const usernameTaken =
      isAdminCollision ||
      registeredUsers.some((u) => u.username.toLowerCase() === lowerUser) ||
      (remoteUsers?.some(
        (u) => typeof u?.username === 'string' && u.username.trim().toLowerCase() === lowerUser
      ) ??
        false);

    if (usernameTaken) {
      recordFailedAttempt(clientIp);
      res.status(409).json({
        error: 'Username sudah terdaftar. Silakan gunakan username lain atau langsung masuk.',
      });
      return;
    }

    const emailTaken =
      registeredUsers.some((u) => u.email.toLowerCase() === rawEmail) ||
      (remoteUsers?.some(
        (u) => typeof u?.email === 'string' && u.email.trim().toLowerCase() === rawEmail
      ) ??
        false);

    if (emailTaken) {
      recordFailedAttempt(clientIp);
      res.status(409).json({
        error: 'Email sudah terdaftar. Silakan gunakan email lain atau masuk dengan akun Anda.',
      });
      return;
    }

    // Prevent two strangers from claiming the same store/branch tenant name
    const branchTaken =
      registeredUsers.some((u) => u.branch.trim().toLowerCase() === lowerBranch) ||
      (remoteUsers?.some(
        (u) => typeof u?.branch === 'string' && sanitizeBranchName(u.branch).toLowerCase() === lowerBranch
      ) ??
        false);

    if (branchTaken) {
      recordFailedAttempt(clientIp);
      res.status(409).json({
        error:
          'Nama toko / konter tersebut sudah terdaftar. Jika Anda karyawan toko ini, minta Admin Toko menambahkan akun Anda dari menu Pengaturan.',
      });
      return;
    }

    const hashed = hashPassword(rawPassword);
    const nowIso = new Date().toISOString();
    const initialStatus: AccountStatus = requireAdminApproval ? 'Menunggu' : 'Aktif';
    const record: RegisteredUserRecord = {
      id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      username: rawUsername,
      email: rawEmail,
      whatsapp: normalizedWa,
      branch,
      // Public signups become store owners ('admin_toko') for their own unique store/branch — never 'super_admin'
      role: 'admin_toko',
      status: initialStatus,
      createdAt: nowIso,
      salt: hashed.salt,
      hash: hashed.hash,
      syncedToSheet: false,
    };

    let sheetNotice =
      initialStatus === 'Menunggu'
        ? 'Pendaftaran toko diterima dengan status Menunggu persetujuan penyedia POS (Super Admin). Atur URL Google Apps Script agar otomatis tercatat ke tab Pengguna.'
        : 'Akun Admin Toko aktif terdaftar di server. Atur URL Google Apps Script agar otomatis tercatat ke tab Pengguna.';

    if (scriptInfo.url) {
      try {
        const result = await postToAppsScript(scriptInfo.url, {
          action: 'register_user',
          syncedAt: nowIso,
          user: {
            id: record.id,
            username: record.username,
            email: record.email,
            whatsapp: record.whatsapp,
            branch: record.branch,
            role: record.role,
            status: record.status,
            createdAt: record.createdAt,
            // Password is never sent in plaintext — only salted scrypt digest
            passwordHash: `${record.salt}:${record.hash}`,
          },
        });

        const remoteObj =
          typeof result.data === 'object' && result.data !== null
            ? (result.data as { ok?: unknown; error?: unknown })
            : null;

        if (
          result.status >= 200 &&
          result.status < 400 &&
          !isAppsScriptErrorHtml(result.bodyText) &&
          remoteObj?.ok !== false
        ) {
          record.syncedToSheet = true;
          sheetNotice =
            initialStatus === 'Menunggu'
              ? 'Pendaftaran toko berhasil disimpan ke Google Sheet dengan status Menunggu. Setelah disetujui Super Admin, Anda dapat masuk dan menambahkan karyawan di menu Pengaturan.'
              : 'Akun Admin Toko berhasil didaftarkan dan langsung aktif. Anda dapat menambahkan akun karyawan di menu Pengaturan.';
        } else {
          sheetNotice =
            typeof remoteObj?.error === 'string'
              ? remoteObj.error
              : 'Akun toko dibuat, namun Google Apps Script belum menyimpan data (pastikan versi terbaru doPost sudah di-deploy dengan akses "Anyone").';
        }
      } catch {
        sheetNotice =
          'Akun toko dibuat, namun gagal menghubungi Google Sheet saat ini. Super Admin dapat menyinkronkan ulang dari Pengaturan.';
      }
    }

    registeredUsers.unshift(record);
    clearAttempts(clientIp);

    if (initialStatus === 'Menunggu') {
      res.status(201).json({
        pendingApproval: true,
        syncedToSheet: record.syncedToSheet,
        sheetNotice,
        user: {
          id: record.id,
          username: record.username,
          displayName: record.username,
          email: record.email,
          whatsapp: record.whatsapp,
          branch: record.branch,
          role: 'admin_toko',
          status: record.status,
        },
      });
      return;
    }

    const session = signSessionToken({
      username: record.username,
      role: 'admin_toko',
      email: record.email,
      whatsapp: record.whatsapp,
      branch: record.branch,
    });

    res.status(201).json({
      pendingApproval: false,
      token: session.token,
      expiresAt: session.expiresAt,
      syncedToSheet: record.syncedToSheet,
      sheetNotice,
      user: {
        id: record.id,
        username: record.username,
        displayName: record.username,
        email: record.email,
        whatsapp: record.whatsapp,
        branch: record.branch,
        role: 'admin_toko',
        status: record.status,
      },
    });
  });

  // Add employee ('pengguna') account under caller's store/branch (admin_toko locked to own branch & 'pengguna'; super_admin may choose branch and 'pengguna'|'admin_toko')
  app.post('/api/auth/users/employee', requireManagerAuth, async (req: AuthenticatedRequest, res) => {
    const callerRole = req.authSession?.role ?? 'pengguna';
    const callerBranch = sanitizeBranchName(req.authSession?.branch);

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawWa = typeof req.body?.whatsapp === 'string' ? req.body.whatsapp.trim() : '';

    if (!/^[a-zA-Z0-9._-]{3,40}$/.test(rawUsername)) {
      res.status(400).json({
        error: 'Username karyawan harus 3–40 karakter (huruf, angka, titik, garis bawah, atau strip).',
      });
      return;
    }
    if (rawPassword.length < 6 || rawPassword.length > 128) {
      res.status(400).json({
        error: 'Password karyawan harus terdiri dari 6 hingga 128 karakter.',
      });
      return;
    }
    if (rawEmail.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawEmail)) {
      res.status(400).json({
        error: 'Masukkan alamat email karyawan yang valid.',
      });
      return;
    }

    const normalizedWa = normalizeWhatsapp(rawWa);
    if (!normalizedWa) {
      res.status(400).json({
        error: 'Nomor WhatsApp karyawan harus berisi 8–16 digit angka (contoh: 081234567890).',
      });
      return;
    }

    // Strict server-side scoping: admin_toko can ONLY add 'pengguna' inside their own branch
    let assignedBranch = callerBranch;
    let assignedRole: Exclude<UserRole, 'super_admin'> = 'pengguna';

    if (callerRole === 'admin_toko') {
      if (!assignedBranch) {
        res.status(400).json({
          error: 'Nama cabang pada akun Admin Toko tidak ditemukan. Silakan masuk ulang.',
        });
        return;
      }
      assignedRole = 'pengguna';
    } else {
      const requestedBranch = sanitizeBranchName(req.body?.branch);
      if (requestedBranch.length < 2) {
        res.status(400).json({
          error: 'Pilih atau masukkan nama toko / cabang minimal 2 karakter.',
        });
        return;
      }
      assignedBranch = requestedBranch;
      assignedRole = req.body?.role === 'admin_toko' ? 'admin_toko' : 'pengguna';
    }

    const envCreds = getEnvAdminCredentials();
    const lowerUser = rawUsername.toLowerCase();
    const isAdminCollision =
      (envCreds && envCreds.username.toLowerCase() === lowerUser) ||
      (claimedAdminCredential && claimedAdminCredential.username.toLowerCase() === lowerUser);

    const scriptInfo = getEffectiveAppsScriptUrl();
    const remoteUsers = scriptInfo.url ? await fetchSheetUsers(scriptInfo.url) : null;

    if (
      isAdminCollision ||
      registeredUsers.some((u) => u.username.toLowerCase() === lowerUser) ||
      (remoteUsers?.some(
        (u) => typeof u?.username === 'string' && u.username.trim().toLowerCase() === lowerUser
      ) ??
        false)
    ) {
      res.status(409).json({
        error: 'Username sudah dipakai. Gunakan username lain untuk karyawan ini.',
      });
      return;
    }

    if (
      registeredUsers.some((u) => u.email.toLowerCase() === rawEmail) ||
      (remoteUsers?.some(
        (u) => typeof u?.email === 'string' && u.email.trim().toLowerCase() === rawEmail
      ) ??
        false)
    ) {
      res.status(409).json({
        error: 'Email sudah terdaftar. Gunakan email lain untuk karyawan ini.',
      });
      return;
    }

    const hashed = hashPassword(rawPassword);
    const nowIso = new Date().toISOString();
    const record: RegisteredUserRecord = {
      id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      username: rawUsername,
      email: rawEmail,
      whatsapp: normalizedWa,
      branch: assignedBranch,
      role: assignedRole,
      status: 'Aktif',
      createdAt: nowIso,
      salt: hashed.salt,
      hash: hashed.hash,
      syncedToSheet: false,
    };

    let notice = `Karyawan ${record.username} ditambahkan (Aktif) di toko ${record.branch}.`;
    if (scriptInfo.url) {
      try {
        const result = await postToAppsScript(scriptInfo.url, {
          action: 'register_user',
          syncedAt: nowIso,
          user: {
            id: record.id,
            username: record.username,
            email: record.email,
            whatsapp: record.whatsapp,
            branch: record.branch,
            role: record.role,
            status: record.status,
            createdAt: record.createdAt,
            passwordHash: `${record.salt}:${record.hash}`,
          },
        });
        const remoteObj =
          typeof result.data === 'object' && result.data !== null
            ? (result.data as { ok?: unknown })
            : null;
        if (
          result.status >= 200 &&
          result.status < 400 &&
          !isAppsScriptErrorHtml(result.bodyText) &&
          remoteObj?.ok !== false
        ) {
          record.syncedToSheet = true;
          notice = `Karyawan ${record.username} berhasil ditambahkan & tersimpan ke Google Sheet (cabang ${record.branch}).`;
        } else {
          notice = `Karyawan ${record.username} dibuat di server, namun Google Sheet belum menyimpan baris baru.`;
        }
      } catch {
        notice = `Karyawan ${record.username} dibuat di server, namun gagal menghubungi Google Sheet saat ini.`;
      }
    }

    registeredUsers.unshift(record);
    res.status(201).json({
      ok: true,
      syncedToSheet: record.syncedToSheet,
      notice,
      user: {
        id: record.id,
        username: record.username,
        email: record.email,
        whatsapp: record.whatsapp,
        branch: record.branch,
        role: record.role,
        status: record.status,
        createdAt: record.createdAt,
        syncedToSheet: record.syncedToSheet,
      },
    });
  });

  // Admin & Registered User login — verifies Google Sheet Status column when configured so approvals/blocks & restarts work seamlessly
  app.post('/api/auth/login', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan login gagal. Coba lagi beberapa menit lagi.',
      });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) {
      res.status(400).json({ error: 'Username/email dan password wajib diisi.' });
      return;
    }

    const envCreds = getEnvAdminCredentials();

    // 1. Check env-configured super_admin
    if (envCreds) {
      const userOk = verifySecretString(username, envCreds.username);
      const passOk = verifySecretString(password, envCreds.password);
      if (userOk && passOk) {
        clearAttempts(clientIp);
        const session = signSessionToken({
          username: envCreds.username,
          role: 'super_admin',
          branch: 'Pusat (Super Admin)',
        });
        res.json({
          token: session.token,
          expiresAt: session.expiresAt,
          user: {
            username: envCreds.username,
            displayName: envCreds.username,
            branch: 'Pusat (Super Admin)',
            role: 'super_admin',
            status: 'Aktif',
          },
        });
        return;
      }
    } else if (claimedAdminCredential) {
      // 2. Check claimed first-run super_admin
      const userOk = verifySecretString(username, claimedAdminCredential.username);
      const passOk = verifyPasswordHash(password, claimedAdminCredential);
      if (userOk && passOk) {
        clearAttempts(clientIp);
        const session = signSessionToken({
          username: claimedAdminCredential.username,
          role: 'super_admin',
          branch: 'Pusat (Super Admin)',
        });
        res.json({
          token: session.token,
          expiresAt: session.expiresAt,
          user: {
            username: claimedAdminCredential.username,
            displayName: claimedAdminCredential.username,
            branch: 'Pusat (Super Admin)',
            role: 'super_admin',
            status: 'Aktif',
          },
        });
        return;
      }
    }

    // 3. Check authoritative Google Sheet user row first (honors live Role, Status & Cabang edits in Sheet)
    const lowerInput = username.toLowerCase();
    const scriptInfo = getEffectiveAppsScriptUrl();
    let candidateUser: {
      id: string;
      username: string;
      email: string;
      whatsapp: string;
      branch: string;
      role: UserRole;
      status: AccountStatus;
      salt: string;
      hash: string;
    } | null = null;

    if (scriptInfo.url) {
      try {
        const result = await postToAppsScript(scriptInfo.url, {
          action: 'find_user',
          identifier: username,
        });
        const remote =
          typeof result.data === 'object' && result.data !== null
            ? (result.data as { ok?: unknown; user?: RemoteSheetUserRow | null })
            : null;
        if (
          result.status >= 200 &&
          result.status < 400 &&
          !isAppsScriptErrorHtml(result.bodyText) &&
          remote?.user &&
          typeof remote.user.username === 'string'
        ) {
          const digest = parseStoredDigest(remote.user.passwordHash);
          if (digest) {
            const parsedRole = normalizeUserRole(remote.user.role);
            // Prevent arbitrary sheet rows from claiming super_admin if env/claimed admin exists
            const effectiveRole: UserRole =
              parsedRole === 'super_admin' ? 'pengguna' : parsedRole;
            candidateUser = {
              id:
                typeof remote.user.id === 'string' && remote.user.id.trim()
                  ? remote.user.id.trim()
                  : `usr-${remote.user.username}`,
              username: remote.user.username.trim(),
              email: typeof remote.user.email === 'string' ? remote.user.email.trim() : '',
              whatsapp:
                typeof remote.user.whatsapp === 'string' ? remote.user.whatsapp.trim() : '',
              branch: sanitizeBranchName(remote.user.branch) || 'Cabang Utama',
              role: effectiveRole,
              status: normalizeAccountStatus(remote.user.status),
              salt: digest.salt,
              hash: digest.hash,
            };
          }
        }
      } catch {
        // Fallback to in-memory mirror if Sheet temporarily unreachable
      }
    }

    if (!candidateUser) {
      const localMatch = registeredUsers.find(
        (u) =>
          u.username.toLowerCase() === lowerInput || u.email.toLowerCase() === lowerInput
      );
      if (localMatch) {
        candidateUser = {
          id: localMatch.id,
          username: localMatch.username,
          email: localMatch.email,
          whatsapp: localMatch.whatsapp,
          branch: localMatch.branch,
          role: localMatch.role,
          status: localMatch.status,
          salt: localMatch.salt,
          hash: localMatch.hash,
        };
      }
    }

    if (
      candidateUser &&
      verifyPasswordHash(password, {
        username: candidateUser.username,
        salt: candidateUser.salt,
        hash: candidateUser.hash,
      })
    ) {
      if (candidateUser.status === 'Menunggu') {
        res.status(403).json({
          error:
            candidateUser.role === 'admin_toko'
              ? 'Akun toko Anda masih berstatus Menunggu persetujuan penyedia POS (Super Admin). Tunggu disetujui atau hubungi pengelola aplikasi.'
              : 'Akun karyawan Anda masih berstatus Menunggu persetujuan Admin Toko atau Super Admin.',
        });
        return;
      }
      if (candidateUser.status === 'Diblokir') {
        res.status(403).json({
          error:
            'Akun Anda sedang Diblokir oleh Admin. Hubungi pengelola Delta Center untuk membuka kembali akses.',
        });
        return;
      }

      clearAttempts(clientIp);
      const session = signSessionToken({
        username: candidateUser.username,
        role: candidateUser.role,
        email: candidateUser.email,
        whatsapp: candidateUser.whatsapp,
        branch: candidateUser.branch,
      });
      res.json({
        token: session.token,
        expiresAt: session.expiresAt,
        user: {
          id: candidateUser.id,
          username: candidateUser.username,
          displayName: candidateUser.username,
          email: candidateUser.email,
          whatsapp: candidateUser.whatsapp,
          branch: candidateUser.branch,
          role: candidateUser.role,
          status: candidateUser.status,
        },
      });
      return;
    }

    if (!envCreds && !claimedAdminCredential && registeredUsers.length === 0 && !scriptInfo.url) {
      res.status(409).json({
        error:
          'Belum ada akun yang aktif. Aktifkan akun Super Admin atau daftar akun terlebih dahulu.',
      });
      return;
    }

    recordFailedAttempt(clientIp);
    res.status(401).json({ error: 'Username/email atau password salah.' });
  });

  // Verify active Bearer token session (super_admin, admin_toko, or pengguna)
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const session = req.authSession;
    const username = session?.sub ?? 'Pengguna';
    res.json({
      user: {
        username,
        displayName: username,
        email: session?.email ?? null,
        whatsapp: session?.whatsapp ?? null,
        branch: session?.branch ?? null,
        role: session?.role ?? 'pengguna',
      },
    });
  });

  // Manager directory — super_admin sees ALL accounts; admin_toko sees strictly their own branch (pengguna/admin_toko in same branch, never super_admin)
  app.get('/api/auth/users', requireManagerAuth, async (req: AuthenticatedRequest, res) => {
    const callerRole = req.authSession?.role ?? 'pengguna';
    const callerBranch = (req.authSession?.branch ?? '').trim().toLowerCase();
    const adminRow = buildAdminDirectoryRow();
    const byUsername = new Map<
      string,
      {
        id: string;
        username: string;
        email: string;
        whatsapp: string;
        branch: string;
        role: UserRole;
        status: AccountStatus;
        createdAt: string;
        syncedToSheet: boolean;
      }
    >();

    if (adminRow && callerRole === 'super_admin') {
      byUsername.set(adminRow.username.toLowerCase(), {
        id: adminRow.id,
        username: adminRow.username,
        email: adminRow.email,
        whatsapp: adminRow.whatsapp,
        branch: adminRow.branch,
        role: adminRow.role,
        status: adminRow.status,
        createdAt: adminRow.createdAt,
        syncedToSheet: adminRow.syncedToSheet,
      });
    }

    let loadedFromSheet = false;
    const scriptInfo = getEffectiveAppsScriptUrl();
    if (scriptInfo.url) {
      try {
        const result = await postToAppsScript(scriptInfo.url, { action: 'list_users' });
        const remote =
          typeof result.data === 'object' && result.data !== null
            ? (result.data as { ok?: unknown; users?: unknown })
            : null;
        if (
          result.status >= 200 &&
          result.status < 400 &&
          !isAppsScriptErrorHtml(result.bodyText) &&
          Array.isArray(remote?.users)
        ) {
          loadedFromSheet = true;
          for (const item of remote.users as RemoteSheetUserRow[]) {
            const uname = typeof item?.username === 'string' ? item.username.trim() : '';
            if (!uname) continue;
            const roleVal = normalizeUserRole(item?.role);
            byUsername.set(uname.toLowerCase(), {
              id: typeof item?.id === 'string' && item.id.trim() ? item.id.trim() : `usr-${uname}`,
              username: uname,
              email: typeof item?.email === 'string' ? item.email.trim() : '-',
              whatsapp: typeof item?.whatsapp === 'string' ? item.whatsapp.trim() : '-',
              branch:
                sanitizeBranchName(item?.branch) ||
                (roleVal === 'super_admin' ? 'Pusat (Super Admin)' : 'Cabang Utama'),
              role: roleVal,
              status: roleVal === 'super_admin' ? 'Aktif' : normalizeAccountStatus(item?.status),
              createdAt:
                typeof item?.createdAt === 'string' && item.createdAt.trim()
                  ? item.createdAt.trim()
                  : serverStartedAt,
              syncedToSheet: true,
            });
          }
        }
      } catch {
        // Fallback to local mirror
      }
    }

    for (const u of registeredUsers) {
      if (!byUsername.has(u.username.toLowerCase())) {
        byUsername.set(u.username.toLowerCase(), {
          id: u.id,
          username: u.username,
          email: u.email,
          whatsapp: u.whatsapp,
          branch: u.branch,
          role: u.role,
          status: u.status,
          createdAt: u.createdAt,
          syncedToSheet: u.syncedToSheet,
        });
      }
    }

    const allUsers = Array.from(byUsername.values());
    const visibleUsers =
      callerRole === 'super_admin'
        ? allUsers
        : allUsers.filter(
            (u) =>
              u.role !== 'super_admin' &&
              u.branch.trim().toLowerCase() === callerBranch
          );

    res.json({
      users: visibleUsers,
      requireApproval: requireAdminApproval,
      loadedFromSheet,
    });
  });

  // Approve/block/branch/role management:
  // - super_admin can manage status, branch, and role ('admin_toko' | 'pengguna') for any non-super_admin account
  // - admin_toko can ONLY manage status ('Menunggu' | 'Aktif' | 'Diblokir') for 'pengguna' accounts in their OWN branch
  app.patch('/api/auth/users/:id/status', requireManagerAuth, async (req: AuthenticatedRequest, res) => {
    const callerRole = req.authSession?.role ?? 'pengguna';
    const callerBranch = (req.authSession?.branch ?? '').trim().toLowerCase();
    const targetId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    const targetUsername =
      typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawStatus = req.body?.status;
    const rawRole = req.body?.role;

    if (
      rawStatus !== undefined &&
      rawStatus !== 'Menunggu' &&
      rawStatus !== 'Aktif' &&
      rawStatus !== 'Diblokir'
    ) {
      res.status(400).json({
        error: 'Status tidak valid. Pilih Menunggu, Aktif, atau Diblokir.',
      });
      return;
    }

    if (rawRole !== undefined && rawRole !== 'admin_toko' && rawRole !== 'pengguna') {
      res.status(400).json({
        error: 'Role tidak valid. Pilih admin_toko atau pengguna.',
      });
      return;
    }

    if (targetId === 'admin-primary') {
      res.status(400).json({ error: 'Akun super_admin utama tidak dapat diubah atau diblokir.' });
      return;
    }

    const nextBranch =
      typeof req.body?.branch === 'string' && req.body.branch.trim().length >= 2
        ? sanitizeBranchName(req.body.branch)
        : undefined;

    if (callerRole === 'admin_toko') {
      if (rawRole !== undefined || nextBranch !== undefined) {
        res.status(403).json({
          error: 'Hanya super_admin yang dapat mengubah role atau memindahkan cabang.',
        });
        return;
      }

      // Look up authoritative target row before allowing branch-scoped admin_toko action
      let targetBranch = '';
      let targetRole: UserRole = 'pengguna';
      const localCheck = registeredUsers.find(
        (u) =>
          u.id === targetId ||
          (targetUsername && u.username.toLowerCase() === targetUsername.toLowerCase())
      );
      if (localCheck) {
        targetBranch = localCheck.branch;
        targetRole = localCheck.role;
      }

      const checkScript = getEffectiveAppsScriptUrl();
      if (checkScript.url && targetUsername) {
        try {
          const checkRes = await postToAppsScript(checkScript.url, {
            action: 'find_user',
            identifier: targetUsername,
          });
          const remote =
            typeof checkRes.data === 'object' && checkRes.data !== null
              ? (checkRes.data as { user?: RemoteSheetUserRow | null })
              : null;
          if (remote?.user) {
            targetBranch = sanitizeBranchName(remote.user.branch);
            targetRole = normalizeUserRole(remote.user.role);
          }
        } catch {
          // Use local fallback
        }
      }

      if (!targetBranch || targetBranch.toLowerCase() !== callerBranch) {
        res.status(403).json({
          error: 'admin_toko hanya dapat mengelola pengguna di cabangnya sendiri.',
        });
        return;
      }
      if (targetRole !== 'pengguna') {
        res.status(403).json({
          error: 'admin_toko hanya dapat menyetujui atau memblokir akun pengguna.',
        });
        return;
      }
    }

    const localMatch = registeredUsers.find(
      (u) =>
        u.id === targetId ||
        (targetUsername && u.username.toLowerCase() === targetUsername.toLowerCase())
    );
    if (localMatch) {
      if (rawStatus !== undefined) localMatch.status = rawStatus;
      if (rawRole !== undefined) localMatch.role = rawRole;
      if (nextBranch) localMatch.branch = nextBranch;
    }

    let syncedToSheet = false;
    const changeSummary = [
      rawStatus ? `Status → ${rawStatus}` : null,
      rawRole ? `Role → ${rawRole}` : null,
      nextBranch ? `Cabang → ${nextBranch}` : null,
    ]
      .filter(Boolean)
      .join(', ');
    let notice = `${changeSummary || 'Perubahan'} disimpan di server.`;
    const scriptInfo = getEffectiveAppsScriptUrl();

    if (scriptInfo.url) {
      try {
        const result = await postToAppsScript(scriptInfo.url, {
          action: 'update_user_status',
          id: targetId,
          username: targetUsername || localMatch?.username || '',
          ...(rawStatus !== undefined ? { status: rawStatus } : {}),
          ...(rawRole !== undefined ? { role: rawRole } : {}),
          ...(nextBranch ? { branch: nextBranch } : {}),
        });
        const remote =
          typeof result.data === 'object' && result.data !== null
            ? (result.data as { ok?: unknown; updated?: unknown })
            : null;
        if (
          result.status >= 200 &&
          result.status < 400 &&
          !isAppsScriptErrorHtml(result.bodyText) &&
          remote?.ok === true
        ) {
          syncedToSheet = true;
          if (localMatch) localMatch.syncedToSheet = true;
          notice = `${targetUsername || targetId} diperbarui (${changeSummary}) dan tersimpan di Google Sheet.`;
        } else {
          notice =
            'Perubahan disimpan di server. Pastikan kode Apps Script terbaru (mendukung Role, Status & Cabang) sudah di-deploy.';
        }
      } catch {
        notice =
          'Perubahan disimpan di server, namun gagal memperbarui Google Sheet saat ini.';
      }
    }

    res.json({ ok: true, syncedToSheet, notice });
  });

  // Protected Apps Script connection status (super_admin only)
  app.get('/api/sheets/config', requireSuperAdminAuth, (_req, res) => {
    const scriptInfo = getEffectiveAppsScriptUrl();
    const maskedUrl = scriptInfo.url
      ? `${scriptInfo.url.slice(0, 44)}...${scriptInfo.url.slice(-10)}`
      : null;
    res.json({
      configured: Boolean(scriptInfo.url),
      source: scriptInfo.source,
      maskedUrl,
      secretConfigured: Boolean(getAppsScriptSecret()),
    });
  });

  // Protected Apps Script URL update (super_admin only, strictly allowlisted to https://script.google.com/macros/s/*/exec)
  app.put('/api/sheets/config', requireSuperAdminAuth, (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const secretConfigured = Boolean(getAppsScriptSecret());
    if (!rawUrl) {
      runtimeAppsScriptUrl = null;
      res.json({
        configured: Boolean(getEffectiveAppsScriptUrl().url),
        secretConfigured,
        message: 'URL runtime dihapus.',
      });
      return;
    }
    if (!isAppsScriptUrlValid(rawUrl)) {
      res.status(400).json({
        error:
          'URL tidak valid. Gunakan URL Web App Google Apps Script resmi berformat https://script.google.com/macros/s/.../exec',
      });
      return;
    }
    runtimeAppsScriptUrl = rawUrl;
    res.json({
      configured: true,
      source: process.env.GOOGLE_APPS_SCRIPT_URL?.trim() ? 'env' : 'runtime',
      maskedUrl: `${rawUrl.slice(0, 44)}...${rawUrl.slice(-10)}`,
      secretConfigured,
    });
  });

  // Protected server-side proxy to push POS data + users to Google Apps Script (super_admin only)
  app.post('/api/sheets/sync', requireSuperAdminAuth, async (req: AuthenticatedRequest, res) => {
    const scriptInfo = getEffectiveAppsScriptUrl();
    if (!scriptInfo.url) {
      res.status(400).json({
        error:
          'URL Google Apps Script belum diatur. Masukkan URL Web App di Pengaturan atau atur GOOGLE_APPS_SCRIPT_URL di Secrets.',
      });
      return;
    }

    const branchLabel = sanitizeBranchName(req.body?.branch) || 'Pusat (Super Admin)';
    const intakes = Array.isArray(req.body?.intakes) ? req.body.intakes : [];
    const transactions = Array.isArray(req.body?.transactions) ? req.body.transactions : [];
    const stocks = Array.isArray(req.body?.stocks) ? req.body.stocks : [];
    const purchaseOrders = Array.isArray(req.body?.purchaseOrders) ? req.body.purchaseOrders : [];

    const adminRow = buildAdminDirectoryRow();
    const usersPayload = [
      ...(adminRow
        ? [
            {
              id: adminRow.id,
              username: adminRow.username,
              email: adminRow.email,
              whatsapp: adminRow.whatsapp,
              branch: adminRow.branch,
              role: adminRow.role,
              status: adminRow.status,
              createdAt: adminRow.createdAt,
              passwordHash: adminRow.passwordHash,
            },
          ]
        : []),
      ...registeredUsers.map((u) => ({
        id: u.id,
        username: u.username,
        email: u.email,
        whatsapp: u.whatsapp,
        branch: u.branch,
        role: u.role,
        status: u.status,
        createdAt: u.createdAt,
        passwordHash: `${u.salt}:${u.hash}`,
      })),
    ];

    try {
      const result = await postToAppsScript(scriptInfo.url, {
        action: 'sync',
        syncedAt: new Date().toISOString(),
        actor: req.authSession?.sub ?? 'admin',
        branch: branchLabel,
        counts: {
          intakes: intakes.length,
          transactions: transactions.length,
          stocks: stocks.length,
          purchaseOrders: purchaseOrders.length,
          users: usersPayload.length,
        },
        intakes,
        transactions,
        stocks,
        purchaseOrders,
        users: usersPayload,
      });

      if (result.status >= 400) {
        res.status(502).json({
          error: `Google Apps Script merespons dengan status ${result.status}. Pastikan Web App di-deploy dengan akses "Anyone" dan mendukung doPost(e).`,
        });
        return;
      }

      if (isAppsScriptErrorHtml(result.bodyText)) {
        res.status(502).json({
          error:
            'Fungsi doPost(e) belum tersedia atau terjadi error di Google Apps Script. Salin kode contoh di Pengaturan lalu deploy ulang Web App.',
        });
        return;
      }

      const remoteObj =
        typeof result.data === 'object' && result.data !== null
          ? (result.data as { ok?: unknown; error?: unknown })
          : null;
      if (remoteObj?.ok === false) {
        res.status(502).json({
          error:
            typeof remoteObj.error === 'string'
              ? remoteObj.error
              : 'Google Apps Script menolak permintaan. Pastikan APPS_SCRIPT_SECRET cocok di Secrets dan Script Properties.',
        });
        return;
      }

      adminSyncedToSheet = Boolean(adminRow);
      for (const u of registeredUsers) {
        u.syncedToSheet = true;
      }

      res.json({
        ok: true,
        syncedAt: new Date().toISOString(),
        userCount: usersPayload.length,
        remote: result.data,
      });
    } catch (err: unknown) {
      res.status(502).json({
        error:
          err instanceof Error
            ? `Gagal terhubung ke Google Apps Script: ${err.message}`
            : 'Gagal terhubung ke Google Apps Script.',
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get(/^(?!\/api\/).*/, (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Delta Center server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
