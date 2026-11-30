import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { QueryClient } from '@tanstack/react-query';
import { invalidateDashboardCache } from '../lib/dashboardCache.ts';

interface InvalidationCall {
  queryKey?: readonly unknown[];
  exact?: boolean;
}

describe('Dashboard cache invalidation', () => {
  it('invalidates the shared dashboard prefix, not a stale product-only key', () => {
    const calls: InvalidationCall[] = [];
    const queryClient = {
      invalidateQueries: (filters: InvalidationCall) => {
        calls.push(filters);
      },
    } as unknown as QueryClient;

    invalidateDashboardCache(queryClient);

    assert.deepEqual(calls, [{ queryKey: ['dashboard'] }]);
    assert.equal((calls[0] as InvalidationCall).exact, undefined);
  });
});
