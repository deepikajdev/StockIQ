import type { UserRole } from '../types';

export interface NavItemConfig {
  name: string;
  href: string;
  adminOnly?: boolean;
}

// Shared by the desktop sidebar and mobile drawer so role visibility cannot drift.
export const NAV_ITEMS: NavItemConfig[] = [
  { name: 'Dashboard', href: '/dashboard' },
  { name: 'Products', href: '/products' },
  { name: 'Inventory', href: '/inventory' },
  { name: 'New Sale (POS)', href: '/pos' },
  { name: 'Sales History', href: '/sales' },
  { name: 'Purchases', href: '/purchases' },
  { name: 'Suppliers', href: '/suppliers' },
  { name: 'Alerts & Reorder', href: '/alerts' },
  { name: 'Movement History', href: '/movements' },
  { name: 'Reports', href: '/reports' },
  { name: 'Role Variants', href: '/role-variants' },
  { name: 'Staff Management', href: '/staff', adminOnly: true },
  { name: 'Change Password', href: '/change-password' },
];

export function visibleNavItems(role: UserRole | null | undefined): NavItemConfig[] {
  return NAV_ITEMS.filter((item) => !item.adminOnly || role === 'admin');
}

export function canAccessRoute(role: UserRole | null | undefined, pathname: string): boolean {
  if (!role) return false;
  if (pathname === '/staff' || pathname.startsWith('/staff/')) return role === 'admin';
  return role === 'admin' || role === 'staff';
}
