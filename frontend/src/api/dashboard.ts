// Dashboard read API. One endpoint supplies all aggregated, tenant-scoped KPIs,
// trends, distributions and alerts so the UI never derives totals from a
// truncated client-side page of records.

import { api } from './client';
import type { DashboardSummary } from '../types';

export const DASHBOARD_ENDPOINTS = {
  summary: '/dashboard/summary',
} as const;

export const dashboardApi = {
  summary: (dateFrom?: string | null, dateTo?: string | null) =>
    api.get<DashboardSummary>(DASHBOARD_ENDPOINTS.summary, {
      date_from: dateFrom,
      date_to: dateTo,
    }),
};
