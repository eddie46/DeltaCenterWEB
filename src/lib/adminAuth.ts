import type {
  AccountStatus,
  IntakeRecord,
  PurchaseOrder,
  SavedTransaction,
  StockItem,
  UserRole,
} from '../types/pos';

export interface AdminAuthStatus {
  configured: boolean;
  needsSetup: boolean;
  source: 'env' | 'setup' | 'none';
  appsScriptConfigured: boolean;
  requireApproval: boolean;
}

export interface ServerSessionUser {
  id?: string;
  username: string;
  displayName: string;
  email?: string | null;
  whatsapp?: string | null;
  branch?: string | null;
  role: UserRole;
  status?: AccountStatus;
}

export interface RegisteredUserSummary {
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

export interface RegisterUserResult {
  token?: string;
  expiresAt?: number;
  pendingApproval: boolean;
  user: ServerSessionUser;
  syncedToSheet: boolean;
  sheetNotice: string;
}

export interface AppsScriptConfigInfo {
  configured: boolean;
  source: 'env' | 'runtime' | 'none';
  maskedUrl: string | null;
  secretConfigured?: boolean;
}

// Strict in-memory token store: NEVER persist session Bearer tokens to localStorage or sessionStorage.
let sessionBearerToken: string | null = null;
let currentSessionUser: ServerSessionUser | null = null;

export function getAdminBearerToken(): string | null {
  return sessionBearerToken;
}

export function getAdminSessionUser(): ServerSessionUser | null {
  return currentSessionUser;
}

export function clearAdminSession(): void {
  sessionBearerToken = null;
  currentSessionUser = null;
}

async function apiJson<T>(
  url: string,
  init: RequestInit = {},
  includeAuth = false
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) ?? {}),
  };

  if (includeAuth && sessionBearerToken) {
    headers.Authorization = `Bearer ${sessionBearerToken}`;
  }

  const res = await fetch(url, {
    ...init,
    headers,
  });

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const errMessage =
      typeof data === 'object' &&
      data !== null &&
      'error' in data &&
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Permintaan gagal (${res.status}).`;
    if (res.status === 401 && includeAuth) {
      clearAdminSession();
    }
    throw new Error(errMessage);
  }

  return data as T;
}

export async function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  return apiJson<AdminAuthStatus>('/api/auth/status', { method: 'GET' });
}

export async function setupAdminAccount(params: {
  username: string;
  password: string;
}): Promise<{ token: string; user: ServerSessionUser }> {
  const result = await apiJson<{ token: string; user: ServerSessionUser }>(
    '/api/auth/setup',
    {
      method: 'POST',
      body: JSON.stringify(params),
    }
  );
  sessionBearerToken = result.token;
  currentSessionUser = result.user;
  return result;
}

export async function registerPosUser(params: {
  username: string;
  password: string;
  email: string;
  whatsapp: string;
  branch: string;
}): Promise<RegisterUserResult> {
  const result = await apiJson<RegisterUserResult>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (result.token && !result.pendingApproval) {
    sessionBearerToken = result.token;
    currentSessionUser = result.user;
  }
  return result;
}

export async function loginAdminAccount(params: {
  username: string;
  password: string;
}): Promise<{ token: string; user: ServerSessionUser }> {
  const result = await apiJson<{ token: string; user: ServerSessionUser }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify(params),
    }
  );
  sessionBearerToken = result.token;
  currentSessionUser = result.user;
  return result;
}

export async function fetchRegisteredUsers(): Promise<{
  users: RegisteredUserSummary[];
  requireApproval: boolean;
  loadedFromSheet: boolean;
}> {
  return apiJson<{
    users: RegisteredUserSummary[];
    requireApproval: boolean;
    loadedFromSheet: boolean;
  }>('/api/auth/users', { method: 'GET' }, true);
}

export async function createEmployeeAccount(params: {
  username: string;
  password: string;
  email: string;
  whatsapp: string;
  branch?: string;
  role?: Exclude<UserRole, 'super_admin'>;
}): Promise<{
  ok: boolean;
  syncedToSheet: boolean;
  notice: string;
  user: RegisteredUserSummary;
}> {
  return apiJson<{
    ok: boolean;
    syncedToSheet: boolean;
    notice: string;
    user: RegisteredUserSummary;
  }>(
    '/api/auth/users/employee',
    {
      method: 'POST',
      body: JSON.stringify(params),
    },
    true
  );
}

export async function updateUserAccess(params: {
  id: string;
  username: string;
  status?: AccountStatus;
  role?: Exclude<UserRole, 'super_admin'>;
  branch?: string;
}): Promise<{ ok: boolean; syncedToSheet: boolean; notice: string }> {
  return apiJson<{ ok: boolean; syncedToSheet: boolean; notice: string }>(
    `/api/auth/users/${encodeURIComponent(params.id)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        username: params.username,
        ...(params.status ? { status: params.status } : {}),
        ...(params.role ? { role: params.role } : {}),
        ...(params.branch ? { branch: params.branch } : {}),
      }),
    },
    true
  );
}

export async function updateApprovalPolicy(
  requireApproval: boolean
): Promise<{ requireApproval: boolean }> {
  return apiJson<{ requireApproval: boolean }>(
    '/api/auth/approval-policy',
    {
      method: 'PUT',
      body: JSON.stringify({ requireApproval }),
    },
    true
  );
}

export async function fetchAppsScriptConfig(): Promise<AppsScriptConfigInfo> {
  return apiJson<AppsScriptConfigInfo>(
    '/api/sheets/config',
    { method: 'GET' },
    true
  );
}

export async function updateAppsScriptConfig(
  url: string
): Promise<AppsScriptConfigInfo> {
  return apiJson<AppsScriptConfigInfo>(
    '/api/sheets/config',
    {
      method: 'PUT',
      body: JSON.stringify({ url }),
    },
    true
  );
}

export async function syncPosToAppsScript(payload: {
  branch?: string;
  intakes: IntakeRecord[];
  transactions: SavedTransaction[];
  stocks: StockItem[];
  purchaseOrders: PurchaseOrder[];
}): Promise<{ ok: boolean; syncedAt: string; userCount?: number; remote: unknown }> {
  return apiJson<{ ok: boolean; syncedAt: string; userCount?: number; remote: unknown }>(
    '/api/sheets/sync',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    true
  );
}
