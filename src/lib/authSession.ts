import type { UserProfile } from '../types/eduquizz.ts';

export interface AuthStatusResponse {
  superAdminEmail: string;
  superAdminNeedsSetup: boolean;
  superAdminUsesEnvPassword: boolean;
  database: {
    provider: string;
    mode: string;
    connected: boolean;
    hostConfigured: boolean;
    databaseName: string;
    seeded: boolean;
  };
}

export interface AuthSuccessResponse {
  token: string;
  user: UserProfile;
}

// Strictly in-memory session token (never persisted to localStorage or sessionStorage)
let inMemoryAccessToken: string | null = null;
const listeners = new Set<(token: string | null) => void>();

export function getSessionToken(): string | null {
  return inMemoryAccessToken;
}

export function setSessionToken(token: string | null): void {
  inMemoryAccessToken = token;
  for (const fn of listeners) {
    fn(inMemoryAccessToken);
  }
}

export function clearSessionToken(): void {
  setSessionToken(null);
}

export function onSessionTokenChange(listener: (token: string | null) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function buildAuthHeaders(requireToken = true): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  } else if (requireToken) {
    throw new Error('Please sign in first.');
  }
  return headers;
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(
      typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`
    ) as Error & { code?: string; status?: number };
    if (typeof data?.code === 'string') err.code = data.code;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  const res = await fetch('/api/auth/status');
  return parseJsonResponse<AuthStatusResponse>(res);
}

export async function bootstrapSuperAdmin(input: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<AuthSuccessResponse> {
  const res = await fetch('/api/auth/bootstrap-superadmin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseJsonResponse<AuthSuccessResponse>(res);
  setSessionToken(data.token);
  return data;
}

export async function loginWithEmailPassword(email: string, password: string): Promise<AuthSuccessResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await parseJsonResponse<AuthSuccessResponse>(res);
  setSessionToken(data.token);
  return data;
}

export async function registerAccount(input: {
  displayName: string;
  email: string;
  password: string;
  role: 'teacher' | 'student';
  school: string;
  county: string;
  gradeFocus: string;
}): Promise<AuthSuccessResponse> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseJsonResponse<AuthSuccessResponse>(res);
  setSessionToken(data.token);
  return data;
}

export async function fetchCurrentUser(): Promise<UserProfile | null> {
  if (!inMemoryAccessToken) return null;
  const res = await fetch('/api/auth/me', {
    headers: buildAuthHeaders(true),
  });
  if (res.status === 401) {
    clearSessionToken();
    return null;
  }
  const data = await parseJsonResponse<{ user: UserProfile }>(res);
  return data.user;
}

export async function changeAccountPassword(currentPassword: string, newPassword: string): Promise<string> {
  const res = await fetch('/api/auth/change-password', {
    method: 'POST',
    headers: buildAuthHeaders(true),
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await parseJsonResponse<{ ok: boolean; message: string }>(res);
  return data.message || 'Password updated successfully.';
}

export async function logoutAccount(): Promise<void> {
  try {
    if (inMemoryAccessToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: buildAuthHeaders(false),
      });
    }
  } finally {
    clearSessionToken();
  }
}
