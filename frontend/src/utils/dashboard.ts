// Pure dashboard helpers. Kept free of React, API and import.meta so they can
// be exercised directly by the node:test suite.

import type {
  DashboardAlert,
  DashboardAlertSeverity,
  DashboardAlertType,
  DashboardSeriesPoint,
  DashboardStatusSlice,
} from '../types';

export type DashboardPreset =
  | 'today'
  | 'last_7_days'
  | 'last_30_days'
  | 'last_90_days'
  | 'custom';

export interface DashboardDateRange {
  date_from: string;
  date_to: string;
}

export const DASHBOARD_PRESETS: Array<{ value: DashboardPreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'last_7_days', label: 'Last 7 days' },
  { value: 'last_30_days', label: 'Last 30 days' },
  { value: 'last_90_days', label: 'Last 90 days' },
  { value: 'custom', label: 'Custom range' },
];

const MAX_RANGE_DAYS = 366;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string | null | undefined): value is string {
  if (!value || !ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function utcToday(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function addUtcDays(isoDate: string, days: number): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

/** Inclusive UTC window matching the backend's range validation. */
export function resolveDashboardRange(
  preset: DashboardPreset,
  customFrom: string | null = null,
  customTo: string | null = null,
  now: Date = new Date(),
): DashboardDateRange | null {
  const today = utcToday(now);
  switch (preset) {
    case 'today':
      return { date_from: today, date_to: today };
    case 'last_7_days':
      return { date_from: addUtcDays(today, -6), date_to: today };
    case 'last_30_days':
      return { date_from: addUtcDays(today, -29), date_to: today };
    case 'last_90_days':
      return { date_from: addUtcDays(today, -89), date_to: today };
    case 'custom': {
      if (!isIsoDate(customFrom) || !isIsoDate(customTo) || customFrom > customTo) {
        return null;
      }
      const from = new Date(`${customFrom}T00:00:00Z`).getTime();
      const to = new Date(`${customTo}T00:00:00Z`).getTime();
      const days = Math.round((to - from) / 86_400_000) + 1;
      if (days > MAX_RANGE_DAYS) return null;
      return { date_from: customFrom, date_to: customTo };
    }
    default:
      return null;
  }
}

export function formatDashboardDay(isoDate: string): string {
  if (!isIsoDate(isoDate)) return isoDate;
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`));
}

export interface DashboardChartPoint {
  date: string;
  label: string;
  sales: number;
  orders: number;
  draftOrders: number;
  received: number;
}

export function buildDashboardChartData(points: DashboardSeriesPoint[]): DashboardChartPoint[] {
  return points.map((point) => ({
    date: point.date,
    label: formatDashboardDay(point.date),
    sales: Number(point.sales_revenue) || 0,
    orders: Number(point.purchase_order_value) || 0,
    draftOrders: Number(point.draft_purchase_value) || 0,
    received: Number(point.received_purchase_value) || 0,
  }));
}

export type DashboardMetricKey =
  | 'sales_revenue'
  | 'purchase_order_value'
  | 'draft_purchase_value'
  | 'received_purchase_value';

export function sumDashboardMetric(
  points: DashboardSeriesPoint[],
  key: DashboardMetricKey,
): number {
  return points.reduce((total, point) => total + (Number(point[key]) || 0), 0);
}

export interface DashboardChartSeries {
  dataKey: 'sales' | 'orders' | 'received';
  label: string;
  color: string;
  metricKey: DashboardMetricKey;
}

/** Only series actually rendered in the bar chart; the draft series feeds the KPI sparkline. */
export const DASHBOARD_CHART_SERIES: readonly DashboardChartSeries[] = [
  { dataKey: 'sales', label: 'Sales revenue', color: '#0284c7', metricKey: 'sales_revenue' },
  { dataKey: 'orders', label: 'Purchase orders', color: '#94a3b8', metricKey: 'purchase_order_value' },
  { dataKey: 'received', label: 'Received POs', color: '#0ea5e9', metricKey: 'received_purchase_value' },
];

export function dashboardSeriesLabel(dataKey: string): string {
  return DASHBOARD_CHART_SERIES.find((series) => series.dataKey === dataKey)?.label ?? dataKey;
}

export function dashboardChartTotals(points: DashboardSeriesPoint[]) {
  return DASHBOARD_CHART_SERIES.map((series) => ({
    label: series.label,
    color: series.color,
    total: sumDashboardMetric(points, series.metricKey),
  }));
}

/** Draft-PO sparkline values come only from drafts placed in the selected window. */
export function draftPurchaseSparkline(points: DashboardSeriesPoint[]): number[] {
  return points.map((point) => Number(point.draft_purchase_value) || 0);
}

export function hasDashboardChartActivity(rows: DashboardChartPoint[]): boolean {
  return rows.some(
    (row) => row.sales > 0 || row.orders > 0 || row.draftOrders > 0 || row.received > 0,
  );
}

export function completedSales<T extends { status: string }>(sales: readonly T[]): T[] {
  return sales.filter((sale) => sale.status === 'completed');
}

export function buildStatusChartData(statuses: DashboardStatusSlice[]) {
  return statuses
    .filter((status) => status.product_count > 0)
    .map((status) => ({ name: status.label, value: status.product_count }));
}

export function alertSeverityClass(severity: DashboardAlertSeverity): string {
  switch (severity) {
    case 'high':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'medium':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'low':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

export function alertTypeLabel(type: DashboardAlertType): string {
  switch (type) {
    case 'stockout_risk':
      return 'Stockout risk';
    case 'reorder':
      return 'Reorder';
    case 'inventory_risk':
      return 'Inventory review';
    case 'pending_purchase':
      return 'Draft PO';
    default:
      return 'Cancelled sale';
  }
}

export const UNKNOWN_COST_LABEL = 'Cost unavailable';

/**
 * Alert dates stay as returned by the API. Monetary alerts are formatted only
 * when a value exists; a null reorder cost is shown as unavailable instead of
 * being coerced to ₹0.00.
 */
export function formatDashboardAlertValue(
  alert: Pick<DashboardAlert, 'date' | 'type' | 'value'>,
  formatMoney: (value: string) => string,
  formatDate: (value: string) => string = (value) => value,
): string {
  if (alert.date) return formatDate(alert.date);
  if (alert.value !== null && alert.value !== undefined && alert.value !== '') {
    return formatMoney(alert.value);
  }
  if (alert.type === 'reorder' || alert.type === 'stockout_risk') {
    return UNKNOWN_COST_LABEL;
  }
  return 'Review';
}

export const UNAVAILABLE_LABEL = 'Unavailable';

export function formatDashboardCurrency(
  value: string | number | null | undefined,
  formatMoney: (value: string) => string,
): string {
  if (value === null || value === undefined || value === '') return UNAVAILABLE_LABEL;
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return UNAVAILABLE_LABEL;
  const text = typeof value === 'number' ? value.toFixed(2) : String(value);
  return formatMoney(text);
}

export type DashboardErrorSection = 'summary' | 'recent';

export function dashboardErrorMessage(
  error: unknown,
  section: DashboardErrorSection = 'summary',
): string {
  const subject = section === 'recent' ? 'Recent transactions' : 'Dashboard data';
  const status =
    error && typeof error === 'object' && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : undefined;

  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) {
    return section === 'recent'
      ? 'You do not have permission to view recent transactions.'
      : 'You do not have permission to view this dashboard.';
  }
  if (status === 422) {
    return 'The selected date range is invalid. Choose a valid window and try again.';
  }
  if (status === 0) {
    return `Cannot connect to the StockIQ server. ${subject} was not loaded.`;
  }
  if (status !== undefined && status >= 500) {
    return `${subject} is temporarily unavailable. Please try again.`;
  }
  return `${subject} could not be loaded. Please try again.`;
}
