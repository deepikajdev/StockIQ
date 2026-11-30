import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canChangeOwnPassword,
  canCreateStaff,
  canDeactivateStaff,
  canEditStaff,
  canViewStaff,
} from '../utils/staffRbac.ts';

describe('Staff Management RBAC policy', () => {
  it('grants every staff-management action to admins only', () => {
    assert.equal(canViewStaff('admin'), true);
    assert.equal(canCreateStaff('admin'), true);
    assert.equal(canEditStaff('admin'), true);
    assert.equal(canDeactivateStaff('admin'), true);
  });

  it('denies staff-management actions to staff users', () => {
    assert.equal(canViewStaff('staff'), false);
    assert.equal(canCreateStaff('staff'), false);
    assert.equal(canEditStaff('staff'), false);
    assert.equal(canDeactivateStaff('staff'), false);
  });

  it('ensures staff users cannot enable staff query execution', () => {
    // Staff query hook uses enabled: canViewStaff(user?.role)
    const staffUserRole = 'staff' as const;
    const adminUserRole = 'admin' as const;
    assert.equal(canViewStaff(staffUserRole), false);
    assert.equal(canViewStaff(adminUserRole), true);
  });

  it('lets both authenticated roles change their own password', () => {
    assert.equal(canChangeOwnPassword('admin'), true);
    assert.equal(canChangeOwnPassword('staff'), true);
  });

  it('denies all account actions without an authenticated role', () => {
    assert.equal(canViewStaff(null), false);
    assert.equal(canCreateStaff(undefined), false);
    assert.equal(canEditStaff(null), false);
    assert.equal(canDeactivateStaff(undefined), false);
    assert.equal(canChangeOwnPassword(null), false);
  });
});
