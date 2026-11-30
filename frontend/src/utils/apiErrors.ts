import type { InsufficientStockDetail } from '../types';

/** Return the FastAPI `detail` payload when present, otherwise the raw body. */
export function errorDetailFromBody(body: unknown): unknown {
  if (!body || typeof body !== 'object') return body ?? null;
  const candidate = body as { detail?: unknown };
  return 'detail' in candidate ? candidate.detail ?? null : body;
}

/**
 * Safely normalize both the current `{detail: {...}}` body and the legacy
 * `err.data === detail` shape used by error consumers.
 */
function finiteNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  if (typeof value === 'string' && !value.trim()) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function insufficientStockDetail(payload: unknown): InsufficientStockDetail | undefined {
  const detail = errorDetailFromBody(payload);
  if (!detail || typeof detail !== 'object' || Array.isArray(detail)) return undefined;

  const candidate = detail as Record<string, unknown>;
  if (candidate.code !== 'insufficient_stock') return undefined;
  if (typeof candidate.message !== 'string') return undefined;

  const productId = finiteNumber(candidate.product_id);
  const available = finiteNumber(candidate.available);
  const requested = finiteNumber(candidate.requested);
  if (productId === undefined || available === undefined || requested === undefined) return undefined;

  return {
    code: 'insufficient_stock',
    message: candidate.message,
    product_id: productId,
    available,
    requested,
  };
}
