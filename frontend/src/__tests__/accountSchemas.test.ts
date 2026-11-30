import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  passwordChangeSchema,
  staffCreateSchema,
  staffEditSchema,
} from '../utils/accountSchemas.ts';

const strongPassword = 'StaffPass-2026-Secure!';

describe('Account management schemas', () => {
  it('accepts a valid staff account with matching passwords', () => {
    const result = staffCreateSchema.safeParse({
      email: '  New.Staff@StockIQ.example.com  ',
      full_name: '  New Staff  ',
      password: strongPassword,
      confirm_password: strongPassword,
    });

    assert.equal(result.success, true);
    if (result.success) {
      assert.equal(result.data.email, 'New.Staff@StockIQ.example.com');
      assert.equal(result.data.full_name, 'New Staff');
    }
  });

  it('rejects weak or mismatched staff passwords', () => {
    assert.equal(
      staffCreateSchema.safeParse({
        email: 'new@stockiq.example.com',
        full_name: 'New Staff',
        password: 'short1',
        confirm_password: 'short1',
      }).success,
      false,
    );
    assert.equal(
      staffCreateSchema.safeParse({
        email: 'new@stockiq.example.com',
        full_name: 'New Staff',
        password: strongPassword,
        confirm_password: 'Different-Password1',
      }).success,
      false,
    );
  });

  it('requires a non-empty staff name', () => {
    const result = staffEditSchema.safeParse({ full_name: '   ' });
    assert.equal(result.success, false);
  });

  it('requires the current password and a matching new password', () => {
    const valid = passwordChangeSchema.safeParse({
      current_password: 'OldPass-2026-Secure!',
      new_password: strongPassword,
      confirm_password: strongPassword,
    });
    assert.equal(valid.success, true);

    assert.equal(
      passwordChangeSchema.safeParse({
        current_password: '',
        new_password: strongPassword,
        confirm_password: strongPassword,
      }).success,
      false,
    );
    assert.equal(
      passwordChangeSchema.safeParse({
        current_password: 'OldPass-2026-Secure!',
        new_password: strongPassword,
        confirm_password: 'another-Confirmation1',
      }).success,
      false,
    );
  });
});
