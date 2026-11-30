import type { User, UserRole } from '../types';

export const AUTH_STORAGE_KEYS = {
  token: 'stockiq_token',
  user: 'stockiq_user',
} as const;

export const AUTH_EXPIRED_EVENT = 'stockiq:unauthorized';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface AuthSession {
  token: string | null;
  user: User | null;
}

function isUser(value: unknown): value is User {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'number' &&
    typeof candidate.email === 'string' &&
    typeof candidate.full_name === 'string' &&
    (candidate.role === 'admin' || candidate.role === 'staff') &&
    typeof candidate.business_id === 'number'
  );
}

export function clearAuthSession(storage: StorageLike): void {
  storage.removeItem(AUTH_STORAGE_KEYS.token);
  storage.removeItem(AUTH_STORAGE_KEYS.user);
}

export function readAuthSession(storage: StorageLike): AuthSession {
  const token = storage.getItem(AUTH_STORAGE_KEYS.token);
  const savedUser = storage.getItem(AUTH_STORAGE_KEYS.user);

  if (!token) {
    if (savedUser) storage.removeItem(AUTH_STORAGE_KEYS.user);
    return { token: null, user: null };
  }

  if (!savedUser) {
    // A token is enough to restore the session from /auth/me after refresh.
    return { token, user: null };
  }

  try {
    const parsed: unknown = JSON.parse(savedUser);
    if (isUser(parsed)) return { token, user: parsed };
  } catch {
    // Corrupted cached identity must never break app startup.
  }

  clearAuthSession(storage);
  return { token: null, user: null };
}

export function messageFromApiData(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const body = data as { detail?: unknown };

  if (typeof body.detail === 'string' && body.detail.trim()) return body.detail;

  if (body.detail && typeof body.detail === 'object') {
    const nested = body.detail as { message?: unknown };
    if (typeof nested.message === 'string' && nested.message.trim()) return nested.message;

    if (Array.isArray(body.detail)) {
      const first = body.detail[0] as { msg?: unknown } | undefined;
      if (first && typeof first.msg === 'string' && first.msg.trim()) return first.msg;
    }
  }

  return null;
}

export function authErrorMessage(status: number, isLogin: boolean, detail?: string | null): string {
  const serverMessage = detail?.trim();

  if (status === 401 && isLogin) {
    return serverMessage || 'Invalid email or password.';
  }

  if (status === 401) {
    return 'Session expired. Please log in again.';
  }

  if (status === 403) {
    return serverMessage || 'You do not have permission to perform this action.';
  }

  if (status === 0) {
    return serverMessage || 'Cannot connect to StockIQ server.';
  }

  return serverMessage || 'An unexpected error occurred.';
}

export function landingPathForRole(_role: UserRole | null | undefined): string {
  // Both roles use the same cockpit; the intended destination is handled by
  // ProtectedRoute state when a user was redirected from a protected page.
  return '/dashboard';
}

export function isLoginPath(pathname: string): boolean {
  return pathname === '/login';
}

export function isLoginEndpoint(endpoint: string): boolean {
  return endpoint === '/auth/login';
}

export function shouldDispatchSessionExpiry(
  status: number,
  endpoint: string,
  pathname: string,
): boolean {
  return status === 401 && !isLoginEndpoint(endpoint) && !isLoginPath(pathname);
}

export function shouldVerifySession(
  token: string | null,
  skipToken: string | null,
): boolean {
  if (!token) return false;
  return token !== skipToken;
}

export function resolveSafeRedirect(
  from: unknown,
  fallback = '/dashboard',
): string {
  let target = '';

  if (typeof from === 'string') {
    target = from.trim();
  } else if (from && typeof from === 'object') {
    const loc = from as { pathname?: unknown; search?: unknown; hash?: unknown };
    if (typeof loc.pathname === 'string') {
      const pathname = loc.pathname.trim();
      const search = typeof loc.search === 'string' ? loc.search.trim() : '';
      const hash = typeof loc.hash === 'string' ? loc.hash.trim() : '';
      target = `${pathname}${search}${hash}`;
    }
  }

  if (!target) return fallback;

  // Must begin with a single slash, and must not begin with // or /\ or \\
  if (!target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) {
    return fallback;
  }

  // Must not contain any backslashes anywhere (open redirect vector)
  if (target.includes('\\')) {
    return fallback;
  }

  // Disallow CRLF or control characters
  if (/[\r\n\t\0]/.test(target)) {
    return fallback;
  }

  try {
    const parsed = new URL(target, 'http://localhost');
    // Ensure origin didn't change (e.g. protocol relative, scheme injection)
    if (parsed.origin !== 'http://localhost') {
      return fallback;
    }

    const pathname = parsed.pathname;
    // Disallow redirecting back to /login or /change-password (or empty/root)
    if (
      pathname === '/login' ||
      pathname === '/change-password' ||
      pathname === '' ||
      pathname === '/'
    ) {
      return fallback;
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
