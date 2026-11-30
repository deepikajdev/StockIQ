import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resetAuthQueryCache, type QueryCacheController } from '../utils/authCache.ts';

interface CachedEntry {
  businessId: number;
  label: string;
}

function makeQueryClient(entries: CachedEntry[] = []) {
  const data = new Map<string, CachedEntry>(
    entries.map((entry, index) => [`query-${index}`, entry]),
  );
  const calls: string[] = [];

  const client: QueryCacheController = {
    cancelQueries: () => {
      calls.push('cancel');
      return Promise.resolve();
    },
    clear: () => {
      calls.push('clear');
      data.clear();
    },
  };

  return { client, data, calls };
}

describe('authentication query cache isolation', () => {
  it('Session expiry clearing cached queries', () => {
    const { client, data, calls } = makeQueryClient([
      { businessId: 1, label: 'dashboard summary' },
      { businessId: 1, label: 'recent sales' },
    ]);

    resetAuthQueryCache(client, 'session_expired');

    assert.equal(data.size, 0);
    assert.deepEqual(calls, ['cancel', 'clear']);
  });

  it('Password-change logout clearing cached queries', () => {
    const { client, data, calls } = makeQueryClient([
      { businessId: 1, label: 'staff list' },
      { businessId: 1, label: 'inventory' },
    ]);

    resetAuthQueryCache(client, 'password_changed');

    assert.equal(data.size, 0);
    assert.deepEqual(calls, ['cancel', 'clear']);
  });

  it('Successful re-login not showing previous session data', () => {
    const { client, data } = makeQueryClient([{ businessId: 1, label: 'previous tenant data' }]);

    resetAuthQueryCache(client, 'login_succeeded');

    assert.equal(data.size, 0);
    assert.equal([...data.values()].some((entry) => entry.businessId === 1), false);

    // New data is added only after the new authenticated session is established.
    data.set('dashboard summary business 2', { businessId: 2, label: 'new tenant data' });
    assert.equal(data.size, 1);
    assert.equal([...data.values()][0]?.businessId, 2);
  });
});
