import type { UserRole } from '../types';

export type StaffRole = UserRole | null | undefined;

// staffRole is the role of the authenticated user, never the role being edited.
export const canViewStaff = (staffRole: StaffRole): boolean => staffRole === 'admin';

export const canCreateStaff = (staffRole: StaffRole): boolean => staffRole === 'admin';

export const canEditStaff = (staffRole: StaffRole): boolean => staffRole === 'admin';

export const canDeactivateStaff = (staffRole: StaffRole): boolean => staffRole === 'admin';

export const canChangeOwnPassword = (staffRole: StaffRole): boolean =>
  staffRole === 'admin' || staffRole === 'staff';
