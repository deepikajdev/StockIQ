import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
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
  isIsoDate,
  resolveDashboardRange,
  sumDashboardMetric,
  utcToday,
  UNKNOWN_COST_LABEL,
  UNAVAILABLE_LABEL,
} from '../utils/dashboard.ts';
import type {
  DashboardSeriesPoint,
  DashboardStatusSlice,
} from '../types/index.ts';
import { buildSparklinePoints } from '../utils/sparkline.ts';

const now = new Date('2026-11-30T18:45:00Z');

function point(date: string, sales: string, orders: string, received: string, drafts = '0.00'): DashboardSeriesPoint {
  return {
    date,
    sales_revenue: sales,
    sales_count: 1,
    purchase_order_value: orders,
    purchase_order_count: 1,
    draft_purchase_value: drafts,
    draft_purchase_count: 1,
    received_purchase_value: received,
    received_purchase_count: 1,
  };
}

describe('Dashboard date ranges', () => {
  it('uses UTC regardless of the local clock time', () => {
    assert.equal(utcToday(now), '2026-11-30');
    assert.deepEqual(resolveDashboardRange('today', null, null, now), {
      date_from: '2026-11-30',
      date_to: '2026-11-30',
    });
  });

  it('builds inclusive preset windows', () => {
    assert.deepEqual(resolveDashboardRange('last_7_days', null, null, now), {
      date_from: '2026-11-24',
      date_to: '2026-11-30',
    });
    assert.deepEqual(resolveDashboardRange('last_30_days', null, null, now), {
      date_from: '2026-11-01',
      date_to: '2026-11-30',
    });
    assert.deepEqual(resolveDashboardRange('last_90_days', null, null, now), {
      date_from: '2026-09-02',
      date_to: '2026-11-30',
    });
  });

  it('accepts valid custom ranges and rejects invalid ones', () => {
    assert.deepEqual(resolveDashboardRange('custom', '2026-11-10', '2026-11-12', now), {
      date_from: '2026-11-10',
      date_to: '2026-11-12',
    });
    assert.equal(resolveDashboardRange('custom', '2026-11-12', '2026-11-10', now), null);
    assert.equal(resolveDashboardRange('custom', '2026-02-30', '2026-11-10', now), null);
    assert.equal(resolveDashboardRange('custom', '', '2026-11-10', now), null);
    assert.equal(resolveDashboardRange('custom', '2025-01-01', '2026-11-30', now), null);
  });

  it('validates ISO calendar dates', () => {
    assert.equal(isIsoDate('2026-11-30'), true);
    assert.equal(isIsoDate('2026-13-01'), false);
    assert.equal(isIsoDate(null), false);
  });
});

describe('Dashboard chart helpers', () => {
  const points = [
    point('2026-11-29', '100.00', '40.00', '25.00'),
    point('2026-11-30', '250.50', '0.00', '75.00'),
  ];

  it('maps real series values into chart rows', () => {
    const rows = buildDashboardChartData(points);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].date, '2026-11-29');
    assert.equal(rows[0].sales, 100);
    assert.equal(rows[0].orders, 40);
    assert.equal(rows[1].received, 75);
    assert.match(rows[1].label, /30/);
  });

  it('sums decimal-string metrics without mutating the source', () => {
    assert.equal(sumDashboardMetric(points, 'sales_revenue'), 350.5);
    assert.equal(sumDashboardMetric(points, 'purchase_order_value'), 40);
    assert.equal(sumDashboardMetric(points, 'received_purchase_value'), 100);
    assert.equal(points[0].sales_revenue, '100.00');
  });

  it('omits empty status slices from the distribution chart', () => {
    const statuses: DashboardStatusSlice[] = [
      { status: 'out_of_stock', label: 'Out of stock', product_count: 0, stock_value: '0.00' },
      { status: 'low_stock', label: 'Low stock', product_count: 2, stock_value: '30.00' },
      { status: 'healthy', label: 'Healthy', product_count: 8, stock_value: '900.00' },
    ];
    assert.deepEqual(buildStatusChartData(statuses), [
      { name: 'Low stock', value: 2 },
      { name: 'Healthy', value: 8 },
    ]);
  });

  it('builds SVG sparkline points from real series values', () => {
    const points = buildSparklinePoints([10, 20, 15], 80, 24);
    assert.ok(points);
    const pairs = points.split(' ');
    assert.equal(pairs.length, 3);
    assert.equal(pairs[0], '0.0,22.0');
    assert.equal(pairs[1], '40.0,2.0');
    assert.equal(buildSparklinePoints([5]), null);
  });
});

describe('Dashboard alert presentation', () => {
  it('maps severities and types to readable labels', () => {
    assert.match(alertSeverityClass('high'), /rose/);
    assert.match(alertSeverityClass('medium'), /amber/);
    assert.match(alertSeverityClass('low'), /sky/);
    assert.equal(alertTypeLabel('stockout_risk'), 'Stockout risk');
    assert.equal(alertTypeLabel('pending_purchase'), 'Draft PO');
    assert.equal(alertTypeLabel('cancelled_sale'), 'Cancelled sale');
  });

  it('shows unavailable instead of coercing a null reorder cost to currency', () => {
    let formatCalls = 0;
    const formatMoney = (value: string) => {
      formatCalls += 1;
      return `₹${value}`;
    };

    assert.equal(
      formatDashboardAlertValue(
        { date: null, type: 'reorder', value: null },
        formatMoney,
      ),
      UNKNOWN_COST_LABEL,
    );
    assert.equal(formatCalls, 0);
    assert.equal(
      formatDashboardAlertValue(
        { date: null, type: 'stockout_risk', value: '' },
        formatMoney,
      ),
      UNKNOWN_COST_LABEL,
    );
  });

  it('formats known alert values and preserves dates', () => {
    const formatMoney = (value: string) => `₹${value}`;
    assert.equal(
      formatDashboardAlertValue(
        { date: null, type: 'reorder', value: '0.00' },
        formatMoney,
      ),
      '₹0.00',
    );
    assert.equal(
      formatDashboardAlertValue(
        { date: '2026-11-30', type: 'pending_purchase', value: '200.00' },
        formatMoney,
      ),
      '2026-11-30',
    );
    assert.equal(
      formatDashboardAlertValue(
        { date: null, type: 'pending_purchase', value: null },
        formatMoney,
      ),
      'Review',
    );
  });
});

describe('Phase 3 dashboard helpers', () => {
  it('maps draft purchase values into the draft KPI sparkline', () => {
    const rows = buildDashboardChartData([
      point('2026-11-29', '100.00', '40.00', '25.00', '15.00'),
      point('2026-11-30', '250.50', '0.00', '75.00', '0.00'),
    ]);
    assert.deepEqual(draftPurchaseSparkline(rows.length ? [
      { date: '2026-11-29', sales_revenue: '100.00', sales_count: 1, purchase_order_value: '40.00', purchase_order_count: 1, draft_purchase_value: '15.00', draft_purchase_count: 1, received_purchase_value: '25.00', received_purchase_count: 1 },
      { date: '2026-11-30', sales_revenue: '250.50', sales_count: 1, purchase_order_value: '0.00', purchase_order_count: 1, draft_purchase_value: '0.00', draft_purchase_count: 1, received_purchase_value: '75.00', received_purchase_count: 1 },
    ] : []), [15, 0]);
    assert.equal(rows[0].draftOrders, 15);
  });

  it('provides chart series labels and totals for displayed bars', () => {
    const points = [
      point('2026-11-29', '100.00', '40.00', '25.00'),
      point('2026-11-30', '250.50', '0.00', '75.00'),
    ];
    const totals = dashboardChartTotals(points);
    assert.deepEqual(totals.map((item) => item.label), ['Sales revenue', 'Purchase orders', 'Received POs']);
    assert.deepEqual(totals.map((item) => item.total), [350.5, 40, 100]);
    assert.equal(dashboardSeriesLabel('received'), 'Received POs');
  });

  it('detects when the chart has no activity', () => {
    const rows = buildDashboardChartData([
      point('2026-11-29', '0.00', '0.00', '0.00'),
    ]);
    assert.equal(hasDashboardChartActivity(rows), false);
    assert.equal(hasDashboardChartActivity(buildDashboardChartData([
      point('2026-11-29', '0.00', '1.00', '0.00'),
    ])), true);
  });

  it('excludes cancelled sales from recent transactions', () => {
    const sales = [
      { id: 1, status: 'completed' },
      { id: 2, status: 'cancelled' },
    ];
    assert.deepEqual(completedSales(sales).map((sale) => sale.id), [1]);
  });

  it('preserves unavailable financial values', () => {
    assert.equal(formatDashboardCurrency(null, (value) => value), UNAVAILABLE_LABEL);
    assert.equal(formatDashboardCurrency('12.50', (value) => `money:${value}`), 'money:12.50');
  });

  it('formats alert dates through the supplied formatter', () => {
    const formatDate = (value: string) => `formatted:${value}`;
    assert.equal(
      formatDashboardAlertValue(
        { date: '2026-11-30', type: 'pending_purchase', value: '200.00' },
        (value) => `money:${value}`,
        formatDate,
      ),
      'formatted:2026-11-30',
    );
  });

  it('sanitizes dashboard errors', () => {
    assert.equal(
      dashboardErrorMessage({ status: 500, message: 'secret stack trace' }, 'summary'),
      'Dashboard data is temporarily unavailable. Please try again.',
    );
    assert.equal(
      dashboardErrorMessage({ status: 0 }, 'recent'),
      'Cannot connect to the StockIQ server. Recent transactions was not loaded.',
    );
  });
});
