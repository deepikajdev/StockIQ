import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarDays,
  IndianRupee,
  Package,
  PieChart as PieChartIcon,
  Plus,
  Receipt,
  RefreshCw,
  ShoppingCart,
  Truck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PageHeader } from '../components/common/PageHeader';
import { KpiCard } from '../components/common/KpiCard';
import { DataTable, type Column } from '../components/common/DataTable';
import { EmptyState } from '../components/common/EmptyState';
import { ErrorState } from '../components/common/ErrorState';
import { LoadingSkeleton } from '../components/common/LoadingSkeleton';
import { StatusBadge } from '../components/common/StatusBadge';
import { dashboardApi } from '../api/dashboard';
import { api } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import { formatDate, formatCurrency, formatDateTime } from '../utils/format';
import {
  DASHBOARD_PRESETS,
  alertSeverityClass,
  alertTypeLabel,
  buildDashboardChartData,
  buildStatusChartData,
  completedSales,
  dashboardChartTotals,
  dashboardErrorMessage,
  dashboardSeriesLabel,
  draftPurchaseSparkline,
  formatDashboardAlertValue,
  formatDashboardCurrency,
  hasDashboardChartActivity,
  resolveDashboardRange,
  type DashboardPreset,
} from '../utils/dashboard';
import type { DashboardAlert, Page, Sale } from '../types';

const STATUS_COLORS: Record<string, string> = {
  'Out of stock': '#e11d48',
  'Low stock': '#f59e0b',
  Healthy: '#0284c7',
};

const inputClass =
  'h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-sm outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-100';

function alertHref(alert: DashboardAlert): string {
  if (alert.type === 'pending_purchase') return '/purchases';
  if (alert.type === 'cancelled_sale') return '/sales';
  return alert.entity_id ? `/products/${alert.entity_id}` : '/alerts';
}

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();

  const [preset, setPreset] = useState<DashboardPreset>('last_7_days');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const range = useMemo(
    () => resolveDashboardRange(preset, customFrom || null, customTo || null),
    [preset, customFrom, customTo],
  );

  const {
    data: summary,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: [
      'dashboard',
      'summary',
      range?.date_from ?? null,
      range?.date_to ?? null,
    ],
    queryFn: () => dashboardApi.summary(range?.date_from, range?.date_to),
    enabled: !!range,
    staleTime: 30_000,
  });

  // A small, real ledger sample keeps the existing recent-transactions panel
  // useful without re-deriving any dashboard totals on the client.
  const {
    data: recentSalesData,
    isLoading: recentSalesLoading,
    isFetching: recentSalesFetching,
    error: recentSalesError,
    refetch: refetchRecentSales,
  } = useQuery({
    queryKey: ['dashboard', 'recent-sales', 'completed'],
    queryFn: () => api.get<Page<Sale>>('/sales', { status: 'completed', limit: 5 }),
    staleTime: 30_000,
  });

  const chartData = useMemo(
    () => buildDashboardChartData(summary?.sales_trend ?? []),
    [summary?.sales_trend],
  );
  const statusData = useMemo(
    () => buildStatusChartData(summary?.inventory_by_status ?? []),
    [summary?.inventory_by_status],
  );
  const recentSales = useMemo(
    () => completedSales(recentSalesData?.items ?? []),
    [recentSalesData?.items],
  );
  const chartTotals = useMemo(() => dashboardChartTotals(summary?.sales_trend ?? []), [summary?.sales_trend]);
  const salesSparkline = useMemo(() => chartData.map((row) => row.sales), [chartData]);
  const ordersSparkline = useMemo(() => draftPurchaseSparkline(summary?.sales_trend ?? []), [summary?.sales_trend]);
  const isRefreshing = isFetching || recentSalesFetching;

  const salesColumns: Column<Sale>[] = useMemo(
    () => [
      {
        header: 'Order',
        cell: (sale) => (
          <span className="font-semibold text-sky-700 tabular-nums">#{sale.id}</span>
        ),
      },
      {
        header: 'Timestamp',
        cell: (sale) => (
          <span className="text-slate-500">{formatDateTime(sale.sold_at)}</span>
        ),
      },
      {
        header: 'Customer',
        cell: (sale) => (
          <span className="font-medium text-slate-800">
            {sale.customer_name || 'Walk-in Customer'}
          </span>
        ),
      },
      {
        header: 'Amount',
        align: 'right',
        cell: (sale) => (
          <span className="font-semibold text-slate-900 tabular-nums">
            {formatCurrency(sale.total_amount)}
          </span>
        ),
      },
      {
        header: 'Status',
        align: 'center',
        cell: (sale) => <StatusBadge status={sale.status} />,
      },
    ],
    [],
  );

  const money = (value: string | number | null | undefined) =>
    formatDashboardCurrency(value, formatCurrency);

  const refreshAll = () => {
    void refetch();
    void refetchRecentSales();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations Dashboard"
        subtitle="One live view of inventory value, sales performance, purchasing and replenishment risk."
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-700 ring-1 ring-sky-100">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
            {isAdmin ? 'Administrator' : 'Staff'} · On demand
          </span>
        }
        actions={
          <button
            onClick={refreshAll}
            disabled={isRefreshing}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            {isRefreshing ? 'Refreshing…' : 'Refresh data'}
          </button>
        }
      />

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <CalendarDays className="h-3.5 w-3.5 text-sky-600" />
              Reporting window
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <select
                aria-label="Reporting window"
                value={preset}
                onChange={(event) => setPreset(event.target.value as DashboardPreset)}
                className={inputClass}
              >
                {DASHBOARD_PRESETS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              {preset === 'custom' && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    aria-label="Start date"
                    value={customFrom}
                    max={customTo || undefined}
                    onChange={(event) => setCustomFrom(event.target.value)}
                    className={inputClass}
                  />
                  <span className="text-sm text-slate-400">to</span>
                  <input
                    type="date"
                    aria-label="End date"
                    value={customTo}
                    min={customFrom || undefined}
                    onChange={(event) => setCustomTo(event.target.value)}
                    className={inputClass}
                  />
                </div>
              )}
            </div>
            {!range && (
              <p className="mt-2 text-xs font-medium text-rose-600">
                Choose a valid start and end date. The range cannot exceed 366 days.
              </p>
            )}
          </div>

          <div className="text-xs text-slate-500 lg:text-right">
            {summary ? (
              <span className="tabular-nums">
                {summary.range.date_from} → {summary.range.date_to} ·{' '}
                {summary.range.days} day{summary.range.days === 1 ? '' : 's'} ·{' '}
                {summary.range.timezone}
              </span>
            ) : (
              <span>Dates use UTC day boundaries</span>
            )}
            <div className="mt-1 text-slate-400">
              Signed in as {user?.full_name || user?.email || 'StockIQ user'}
            </div>
          </div>
        </div>
      </section>

      {!range ? (
        <EmptyState
          title="Set a reporting window"
          description="Select a preset or enter a valid custom date range to load the dashboard."
        />
      ) : error ? (
        <ErrorState
          title="Dashboard data unavailable"
          message={dashboardErrorMessage(error, 'summary')}
          onRetry={refreshAll}
        />
      ) : isLoading || !summary ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white"
              />
            ))}
          </div>
          <LoadingSkeleton rows={6} />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              title="Inventory valuation"
              value={money(summary.kpis.total_inventory_value)}
              subtitle="Default warehouse · cost price"
              icon={IndianRupee}
              iconBgColor="bg-sky-50"
              iconColor="text-sky-700"
              trend={{ value: `${summary.kpis.total_products} active SKUs`, isPositive: true }}
              className="border-sky-100"
            />
            <KpiCard
              title="Sales revenue"
              value={money(summary.kpis.total_sales)}
              subtitle={`${summary.kpis.sales_count} completed sale${summary.kpis.sales_count === 1 ? '' : 's'} in window`}
              icon={Receipt}
              iconBgColor="bg-slate-100"
              iconColor="text-slate-800"
              trend={{ value: `${summary.range.days}-day window`, isNeutral: true }}
              sparklineData={salesSparkline}
              className="border-sky-100"
            />
            <KpiCard
              title="Low stock"
              value={summary.kpis.low_stock_products}
              subtitle={`${summary.kpis.out_of_stock_products} out of stock`}
              icon={AlertTriangle}
              iconBgColor="bg-amber-50"
              iconColor="text-amber-600"
              trend={{
                value:
                  summary.kpis.low_stock_products + summary.kpis.out_of_stock_products > 0
                    ? 'Restock review'
                    : 'Healthy',
                isNeutral:
                  summary.kpis.low_stock_products + summary.kpis.out_of_stock_products === 0,
              }}
              className="border-sky-100"
            />
            <KpiCard
              title="Draft purchase orders"
              value={summary.kpis.pending_purchase_orders}
              subtitle={`${money(summary.kpis.pending_purchase_value)} placed in window`}
              icon={Truck}
              iconBgColor="bg-sky-50"
              iconColor="text-sky-700"
              trend={{ value: 'Awaiting receipt', isNeutral: true }}
              sparklineData={ordersSparkline}
              className="border-sky-100"
            />
          </div>

          <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-sky-900 p-5 text-white shadow-sm">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-wider text-sky-200">
                  Operating flow
                </h2>
                <p className="mt-1 max-w-2xl text-xs text-slate-300">
                  {summary.cash_flow.source_note}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  { label: 'Sales revenue', value: summary.cash_flow.sales_revenue },
                  { label: 'Received POs', value: summary.cash_flow.received_purchase_value },
                  { label: 'Draft PO value', value: summary.cash_flow.pending_purchase_value },
                  {
                    label: 'Net operating flow',
                    value: summary.cash_flow.net_operational_flow,
                  },
                ].map((item) => (
                  <div key={item.label}>
                    <div className="text-[11px] uppercase tracking-wide text-slate-300">
                      {item.label}
                    </div>
                    <div
                      className={`mt-1 text-sm font-semibold tabular-nums ${
                        item.label === 'Net operating flow' &&
                        Number(item.value) < 0
                          ? 'text-rose-300'
                          : 'text-white'
                      }`}
                    >
                      {formatCurrency(item.value)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-3">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                    <BarChart3 className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Sales revenue & purchase orders
                    </h3>
                    <p className="text-xs text-slate-500">
                      Daily completed sales, all non-cancelled POs and receipts in window (INR)
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                  {chartTotals.map((total) => (
                    <span key={total.label} className="inline-flex items-center gap-1.5 text-slate-600">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: total.color }} />
                      {total.label}: <span className="font-semibold text-slate-900">{money(total.total)}</span>
                    </span>
                  ))}
                </div>
              </div>

              {!hasDashboardChartActivity(chartData) ? (
                <EmptyState
                  title="No activity in this window"
                  description="Sales and purchase orders will appear here once recorded."
                  className="my-0"
                />
              ) : (
                <div className="h-64 w-full" aria-label="Daily revenue and purchase order trend">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10, fill: '#64748b' }}
                        axisLine={{ stroke: '#e2e8f0' }}
                        tickLine={false}
                        minTickGap={20}
                        interval="preserveStartEnd"
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(value: number) => `₹${value}`}
                        width={64}
                      />
                      <Tooltip
                        formatter={(value: unknown, name: string): [string, string] => [
                          money(typeof value === 'number' ? value : Number(value)),
                          dashboardSeriesLabel(name),
                        ]}
                        contentStyle={{
                          borderRadius: 10,
                          border: '1px solid #e2e8f0',
                          boxShadow: '0 8px 20px rgba(15, 23, 42, 0.08)',
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="sales" fill="#0284c7" radius={[4, 4, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="orders" fill="#94a3b8" radius={[4, 4, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="received" fill="#0ea5e9" radius={[4, 4, 0, 0]} maxBarSize={28} />
                      <Legend
                        verticalAlign="top"
                        wrapperStyle={{ fontSize: 11, paddingBottom: 8 }}
                        formatter={(value: string) => (
                          <span className="text-xs text-slate-600">{dashboardSeriesLabel(value)}</span>
                        )}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                  <PieChartIcon className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Stock health</h3>
                  <p className="text-xs text-slate-500">Active SKUs by warehouse status</p>
                </div>
              </div>

              {statusData.length === 0 ? (
                <EmptyState
                  title="No active stock records"
                  description="Add products to see stock health distribution."
                  className="my-0"
                />
              ) : (
                <div className="h-64 w-full" aria-label="Stock health distribution">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={52}
                        outerRadius={78}
                        paddingAngle={2}
                        isAnimationActive={false}
                      >
                        {statusData.map((entry) => (
                          <Cell
                            key={entry.name}
                            fill={STATUS_COLORS[entry.name] ?? '#94a3b8'}
                          />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: unknown) => [`${value ?? 0} SKUs`, 'Products']} />
                      <Legend
                        formatter={(value: string) => (
                          <span className="text-xs text-slate-600">{value}</span>
                        )}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Priority alerts</h3>
                  <p className="text-xs text-slate-500">
                    Reusing the standard intelligence risk and reorder rules
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">
                  {summary.alert_counts.high ?? summary.alert_counts.critical ?? 0} high priority
                </span>
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                  {summary.alert_counts.needs_reorder ?? 0} reorder
                </span>
                <button
                  onClick={() => navigate('/alerts')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline"
                >
                  View all <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>

            {summary.alerts.length === 0 ? (
              <EmptyState
                title="No priority alerts"
                description="Inventory, purchase and sales signals are currently clear."
                className="my-0"
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {summary.alerts.slice(0, 6).map((alert) => (
                  <button
                    key={alert.id}
                    onClick={() => navigate(alertHref(alert))}
                    className="flex w-full flex-col gap-2 py-3 text-left transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${alertSeverityClass(
                            alert.severity,
                          )}`}
                        >
                          {alertTypeLabel(alert.type)}
                        </span>
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {alert.title}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">{alert.detail}</p>
                    </div>
                    <div className="shrink-0 text-xs font-medium tabular-nums text-slate-500">
                      {formatDashboardAlertValue(alert, formatCurrency, formatDate)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                  <Receipt className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Recent transactions</h3>
                  <p className="text-xs text-slate-500">Latest completed sale ledger entries</p>
                </div>
              </div>
              <button
                onClick={() => navigate('/sales')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline"
              >
                Full ledger <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            {recentSalesError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                {dashboardErrorMessage(recentSalesError, 'recent')}
              </div>
            ) : (
              <DataTable
                columns={salesColumns}
                data={recentSales}
                keyExtractor={(sale) => sale.id}
                isLoading={recentSalesLoading}
                emptyTitle="No completed sales"
                emptyDescription="Completed POS sales will appear here."
              />
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-sky-50/60 px-5 py-4">
            <span className="text-xs font-medium text-slate-600">
              Quick actions are scoped to your role; all dashboard metrics are read-only.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => navigate('/pos')}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-sky-600 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-700"
              >
                <ShoppingCart className="h-3.5 w-3.5" /> New sale
              </button>
              <button
                onClick={() => navigate('/purchases')}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <Truck className="h-3.5 w-3.5" /> Receive purchase
              </button>
              {isAdmin && (
                <button
                  onClick={() => navigate('/products')}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" /> Add product
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Package className="h-3.5 w-3.5" />
            Inventory values use the default warehouse and active products only.
          </div>
        </>
      )}
    </div>
  );
};
