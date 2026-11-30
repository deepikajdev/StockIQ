import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { errorDetailFromBody, insufficientStockDetail } from '../utils/apiErrors.ts';

describe('API error compatibility', () => {
  it('HTTP 409 insufficient-stock response details', () => {
    const responseBody = {
      detail: {
        code: 'insufficient_stock',
        message: 'Insufficient stock for SKU-1: available 3, requested 5',
        product_id: 12,
        available: 3,
        requested: 5,
      },
    };

    const fromBody = insufficientStockDetail(responseBody);
    assert.deepEqual(fromBody, {
      code: 'insufficient_stock',
      message: 'Insufficient stock for SKU-1: available 3, requested 5',
      product_id: 12,
      available: 3,
      requested: 5,
    });

    // ApiError.data now exposes the `detail` payload, but NewSale may also
    // receive the full body via responseBody. Both shapes must work.
    assert.deepEqual(insufficientStockDetail(fromBody), fromBody);
    assert.deepEqual(insufficientStockDetail(responseBody.detail), fromBody);
  });

  it('preserves scalar and array FastAPI detail payloads', () => {
    assert.equal(
      errorDetailFromBody({ detail: 'Invalid email or password' }),
      'Invalid email or password',
    );
    assert.deepEqual(errorDetailFromBody({ detail: [{ msg: 'Invalid value' }] }), [
      { msg: 'Invalid value' },
    ]);
    assert.equal(errorDetailFromBody(null), null);
  });

  it('ignores malformed or unrelated error payloads', () => {
    assert.equal(insufficientStockDetail(null), undefined);
    assert.equal(insufficientStockDetail({ detail: 'Conflict' }), undefined);
    assert.equal(
      insufficientStockDetail({ detail: { code: 'unrelated', available: 1, requested: 2 } }),
      undefined,
    );
    assert.equal(
      insufficientStockDetail({ detail: { code: 'insufficient_stock', available: 'x', requested: 2 } }),
      undefined,
    );
    assert.equal(
      insufficientStockDetail({
        detail: { code: 'insufficient_stock', product_id: '', available: 1, requested: 2 },
      }),
      undefined,
    );
  });
});
