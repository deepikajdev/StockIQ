export type AuthCacheResetReason =
  | 'session_expired'
  | 'password_changed'
  | 'login_succeeded'
  | 'logout';

/** Minimal structural type so cache isolation can be tested without React. */
export interface QueryCacheController {
  cancelQueries: () => Promise<unknown> | unknown;
  clear: () => void;
}

/** Cancel in-flight reads first, then remove every cached query/mutation. */
export function clearAuthQueryCache(queryClient: QueryCacheController): void {
  try {
    void Promise.resolve(queryClient.cancelQueries()).catch(() => undefined);
  } catch {
    // Cancellation is best-effort; clear() still removes cached tenant data.
  }
  queryClient.clear();
}

/**
 * Every auth reset is destructive: no cached user/business data may survive
 * into the next authenticated session. This is called only from event/session
 * handlers, never during ordinary component renders.
 */
export function resetAuthQueryCache(
  queryClient: QueryCacheController,
  reason: AuthCacheResetReason,
): void {
  switch (reason) {
    case 'session_expired':
    case 'password_changed':
    case 'login_succeeded':
    case 'logout':
      clearAuthQueryCache(queryClient);
      return;
  }
}
