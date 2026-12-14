export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  (typeof window !== 'undefined' && !['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? '/api/v1'
    : 'http://127.0.0.1:4000/api/v1');

export type UserRole =
  | 'procurement_officer'
  | 'supplier'
  | 'warehouse_operator'
  | 'production_planner'
  | 'quality_inspector'
  | 'finance_officer';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  plantCode: string;
  warehouseId: string | null;
  department: string;
  approvalLimit: number;
  supplierId: string | null;
}

const ACCESS_KEY = 'ss_access_token';
const REFRESH_KEY = 'ss_refresh_token';
const USER_KEY = 'ss_user_profile';

export function getStoredAuth(): { accessToken: string | null; refreshToken: string | null; user: AuthUser | null } {
  if (typeof window === 'undefined') {
    return { accessToken: null, refreshToken: null, user: null };
  }
  const accessToken = localStorage.getItem(ACCESS_KEY);
  const refreshToken = localStorage.getItem(REFRESH_KEY);
  const rawUser = localStorage.getItem(USER_KEY);
  let user: AuthUser | null = null;
  if (rawUser) {
    try {
      user = JSON.parse(rawUser) as AuthUser;
    } catch {
      user = null;
    }
  }
  return { accessToken, refreshToken, user };
}

export function setStoredAuth(accessToken: string, refreshToken: string, user: AuthUser): void {
  localStorage.setItem(ACCESS_KEY, accessToken);
  localStorage.setItem(REFRESH_KEY, refreshToken);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearStoredAuth(): void {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
}

export class ApiClientError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function tryRefreshToken(): Promise<string | null> {
  const { refreshToken } = getStoredAuth();
  if (!refreshToken) return null;
  try {
    const resp = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!resp.ok) {
      clearStoredAuth();
      return null;
    }
    const json = (await resp.json()) as {
      data: { accessToken: string; refreshToken: string };
    };
    const { user } = getStoredAuth();
    if (user) {
      setStoredAuth(json.data.accessToken, json.data.refreshToken, user);
    }
    return json.data.accessToken;
  } catch {
    return null;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  retryOnAuth = true,
): Promise<T> {
  const { accessToken } = getStoredAuth();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const resp = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (resp.status === 401 && retryOnAuth) {
    const newAccess = await tryRefreshToken();
    if (newAccess) {
      return apiRequest<T>(path, options, false);
    }
  }

  const text = await resp.text();
  let parsed: { success?: boolean; data?: T; error?: { code?: string; message?: string } } = {};
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      // ignore non-json
    }
  }

  if (!resp.ok) {
    throw new ApiClientError(
      resp.status,
      parsed.error?.code || 'REQUEST_FAILED',
      parsed.error?.message || `Request failed with status ${resp.status}`,
    );
  }

  return (parsed.data ?? (parsed as unknown)) as T;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  procurement_officer: 'Procurement Officer',
  supplier: 'Supplier Partner',
  warehouse_operator: 'Warehouse Operator',
  production_planner: 'Production Planner',
  quality_inspector: 'Quality Inspector',
  finance_officer: 'Finance Officer',
};
