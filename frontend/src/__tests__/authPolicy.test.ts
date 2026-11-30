import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTH_EXPIRED_EVENT,
  AUTH_STORAGE_KEYS,
  authErrorMessage,
  clearAuthSession,
  isLoginEndpoint,
  isLoginPath,
  landingPathForRole,
  messageFromApiData,
  readAuthSession,
  shouldDispatchSessionExpiry,
  type StorageLike,
} from '../utils/authPolicy.ts';

class MemoryStorage implements StorageLike {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

const validUser = {
  id: 7,
  email: 'staff@stockiq.example.com',
  full_name: 'Shop Staff',
  role: 'staff',
  business_id: 1,
};

describe('authentication policy', () => {
  it('keeps failed-login 401 errors distinct from session expiry', () => {
    const serverDetail = 'Invalid email or password';
    assert.equal(authErrorMessage(401, true, serverDetail), 'Invalid email or password');
    assert.equal(authErrorMessage(401, true, null), 'Invalid email or password.');
    assert.equal(authErrorMessage(401, false), 'Session expired. Please log in again.');
    assert.equal(AUTH_EXPIRED_EVENT, 'stockiq:unauthorized');
  });

  it('Login 401 still shows invalid credentials, not session expiry', () => {
    assert.equal(isLoginEndpoint('/auth/login'), true);
    assert.equal(isLoginEndpoint('/dashboard/summary'), false);
    assert.equal(
      authErrorMessage(401, true, 'Invalid email or password'),
      'Invalid email or password',
    );
    assert.equal(shouldDispatchSessionExpiry(401, '/auth/login', '/dashboard'), false);
    assert.equal(shouldDispatchSessionExpiry(401, '/dashboard/summary', '/login'), false);
    assert.equal(shouldDispatchSessionExpiry(401, '/dashboard/summary', '/dashboard'), true);
    assert.equal(shouldDispatchSessionExpiry(403, '/dashboard/summary', '/dashboard'), false);
  });

  it('preserves safe server validation details', () => {
    assert.equal(authErrorMessage(422, true, 'Value error, Email is invalid'), 'Value error, Email is invalid');
    assert.equal(authErrorMessage(400, false, 'Current password is incorrect'), 'Current password is incorrect');
    assert.equal(messageFromApiData({ detail: [{ msg: 'Invalid value' }] }), 'Invalid value');
    assert.equal(messageFromApiData({ detail: { message: 'Backend unavailable' } }), 'Backend unavailable');
    assert.equal(messageFromApiData(null), null);
  });

  it('restores a session from a token even when the cached user is missing', () => {
    const storage = new MemoryStorage();
    storage.setItem(AUTH_STORAGE_KEYS.token, 'jwt-token');

    const session = readAuthSession(storage);

    assert.equal(session.token, 'jwt-token');
    assert.equal(session.user, null);
  });

  it('reads a valid cached user and discards corrupted identities', () => {
    const storage = new MemoryStorage();
    storage.setItem(AUTH_STORAGE_KEYS.token, 'jwt-token');
    storage.setItem(AUTH_STORAGE_KEYS.user, JSON.stringify(validUser));
    assert.equal(readAuthSession(storage).user?.email, validUser.email);

    storage.setItem(AUTH_STORAGE_KEYS.user, '{broken-json');
    const recovered = readAuthSession(storage);
    assert.equal(recovered.token, null);
    assert.equal(recovered.user, null);
    assert.equal(storage.getItem(AUTH_STORAGE_KEYS.token), null);
  });

  it('removes a cached user when no token exists', () => {
    const storage = new MemoryStorage();
    storage.setItem(AUTH_STORAGE_KEYS.user, JSON.stringify(validUser));

    const session = readAuthSession(storage);

    assert.equal(session.token, null);
    assert.equal(session.user, null);
    assert.equal(storage.getItem(AUTH_STORAGE_KEYS.user), null);
  });

  it('clears both session keys on logout or expiry', () => {
    const storage = new MemoryStorage();
    storage.setItem(AUTH_STORAGE_KEYS.token, 'jwt-token');
    storage.setItem(AUTH_STORAGE_KEYS.user, JSON.stringify(validUser));

    clearAuthSession(storage);

    assert.equal(storage.getItem(AUTH_STORAGE_KEYS.token), null);
    assert.equal(storage.getItem(AUTH_STORAGE_KEYS.user), null);
  });

  it('uses an exact login-path check', () => {
    assert.equal(isLoginPath('/login'), true);
    assert.equal(isLoginPath('/login-help'), false);
  });

  it('uses the shared cockpit as the landing path for both roles', () => {
    assert.equal(landingPathForRole('admin'), '/dashboard');
    assert.equal(landingPathForRole('staff'), '/dashboard');
    assert.equal(landingPathForRole(null), '/dashboard');
  });
});
