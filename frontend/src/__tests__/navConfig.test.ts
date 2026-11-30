import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { canAccessRoute, NAV_ITEMS, visibleNavItems } from '../utils/navConfig.ts';

const hrefs = (items: { href: string }[]) => items.map((item) => item.href);

describe('Navigation and route policy', () => {
  it('shows Staff Management only to admins', () => {
    assert.ok(hrefs(visibleNavItems('admin')).includes('/staff'));
    assert.ok(!hrefs(visibleNavItems('staff')).includes('/staff'));
    assert.ok(!hrefs(visibleNavItems(null)).includes('/staff'));
  });

  it('offers password change to both authenticated roles', () => {
    assert.ok(hrefs(visibleNavItems('admin')).includes('/change-password'));
    assert.ok(hrefs(visibleNavItems('staff')).includes('/change-password'));
  });

  it('keeps desktop and mobile navigation in parity', () => {
    // Both layouts consume this one array; assert the previously divergent
    // Role Variants entry is present for every authenticated role.
    assert.ok(hrefs(visibleNavItems('admin')).includes('/role-variants'));
    assert.ok(hrefs(visibleNavItems('staff')).includes('/role-variants'));
    assert.equal(
      NAV_ITEMS.filter((item) => item.name === 'Staff Management').length,
      1,
    );
  });

  it('blocks staff from the admin-only route', () => {
    assert.equal(canAccessRoute('admin', '/staff'), true);
    assert.equal(canAccessRoute('staff', '/staff'), false);
    assert.equal(canAccessRoute(null, '/staff'), false);
  });

  it('allows authenticated roles to open ordinary app routes', () => {
    assert.equal(canAccessRoute('staff', '/products'), true);
    assert.equal(canAccessRoute('admin', '/change-password'), true);
    assert.equal(canAccessRoute(undefined, '/dashboard'), false);
  });
});
