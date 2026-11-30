import type { QueryClient } from '@tanstack/react-query';

/**
 * Every dashboard query is keyed by the `['dashboard']` prefix. Mutations that
 * change products, stock or sales use this helper so cached summaries can never
 * outlive the data they describe.
 */
export const DASHBOARD_QUERY_KEY = ['dashboard'] as const;

export function invalidateDashboardCache(queryClient: QueryClient): void {
  queryClient.invalidateQueries({ queryKey: [...DASHBOARD_QUERY_KEY] });
}
