import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  Plus,
  Pencil,
  UserCheck,
  UserX,
  Shield,
  AlertTriangle,
  Eye,
  EyeOff,
} from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { DataTable, Column } from '../components/common/DataTable';
import { StatusBadge } from '../components/common/StatusBadge';
import { Drawer } from '../components/common/Drawer';
import { Modal } from '../components/common/Modal';
import { api } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import {
  staffCreateSchema,
  staffEditSchema,
  type StaffCreateForm,
  type StaffEditForm,
} from '../utils/accountSchemas';
import { canViewStaff } from '../utils/staffRbac';
import type { StaffUser } from '../types';

export const Staff: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null);
  const [deactivatingStaff, setDeactivatingStaff] = useState<StaffUser | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const createForm = useForm<StaffCreateForm>({
    resolver: zodResolver(staffCreateSchema),
    defaultValues: { email: '', full_name: '', password: '', confirm_password: '' },
  });
  const editForm = useForm<StaffEditForm>({
    resolver: zodResolver(staffEditSchema),
    defaultValues: { full_name: '' },
  });

  const { data: staff = [], isLoading, isError } = useQuery({
    queryKey: ['staff'],
    queryFn: () => api.get<StaffUser[]>('/admin/staff'),
    enabled: canViewStaff(user?.role),
  });

  if (!canViewStaff(user?.role)) return <Navigate to="/dashboard" replace />;

  const visibleStaff = staff.filter((member) => {
    const term = search.trim().toLowerCase();
    return (
      !term ||
      member.email.toLowerCase().includes(term) ||
      member.full_name.toLowerCase().includes(term)
    );
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['staff'] });
  const errorMessage = (err: unknown, fallback: string) =>
    err instanceof Error ? err.message : fallback;

  const openCreate = () => {
    setFormError(null);
    setShowPassword(false);
    createForm.reset({ email: '', full_name: '', password: '', confirm_password: '' });
    setIsCreateOpen(true);
  };

  const openEdit = (member: StaffUser) => {
    setFormError(null);
    setEditingStaff(member);
    editForm.reset({ full_name: member.full_name });
  };

  const onSubmitCreate = async (values: StaffCreateForm) => {
    setSubmitting(true);
    setFormError(null);
    try {
      await api.post('/admin/staff', {
        email: values.email.trim().toLowerCase(),
        full_name: values.full_name.trim(),
        password: values.password,
      });
      toast.success(`Staff account created for ${values.full_name.trim()}`);
      setIsCreateOpen(false);
      createForm.reset({ email: '', full_name: '', password: '', confirm_password: '' });
      refresh();
    } catch (err) {
      setFormError(errorMessage(err, 'Could not create the staff account'));
    } finally {
      setSubmitting(false);
    }
  };

  const onSubmitEdit = async (values: StaffEditForm) => {
    if (!editingStaff) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await api.patch(`/admin/staff/${editingStaff.id}`, { full_name: values.full_name.trim() });
      toast.success('Staff details updated');
      setEditingStaff(null);
      refresh();
    } catch (err) {
      setFormError(errorMessage(err, 'Could not update the staff account'));
    } finally {
      setSubmitting(false);
    }
  };

  const activate = async (member: StaffUser) => {
    setSubmitting(true);
    try {
      await api.patch(`/admin/staff/${member.id}`, { is_active: true });
      toast.success(`${member.full_name} can sign in again`);
      refresh();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not activate the account'));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDeactivate = async () => {
    if (!deactivatingStaff) return;
    setSubmitting(true);
    try {
      await api.patch(`/admin/staff/${deactivatingStaff.id}`, { is_active: false });
      toast.success(`${deactivatingStaff.full_name} can no longer sign in`);
      setDeactivatingStaff(null);
      refresh();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not deactivate the account'));
    } finally {
      setSubmitting(false);
    }
  };

  const columns: Column<StaffUser>[] = [
    {
      header: 'Staff member',
      cell: (member) => (
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold text-xs uppercase shrink-0">
            {member.full_name.charAt(0) || 'S'}
          </div>
          <div className="min-w-0">
            <span className="font-semibold text-on-surface block truncate">{member.full_name}</span>
            <span className="text-[11px] text-on-surface-variant truncate block">{member.email}</span>
          </div>
        </div>
      ),
    },
    {
      header: 'Role',
      cell: () => (
        <span className="inline-flex items-center gap-1 text-[12px] text-on-surface-variant">
          <Shield className="w-3.5 h-3.5 text-secondary" />
          Staff
        </span>
      ),
    },
    {
      header: 'Status',
      cell: (member) => (
        <StatusBadge status={member.is_active ? 'active' : 'inactive'} />
      ),
    },
    {
      header: 'Created',
      cell: (member) => (
        <span className="text-[12px] text-on-surface-variant">
          {new Date(member.created_at).toLocaleDateString()}
        </span>
      ),
    },
    {
      header: 'Actions',
      align: 'right',
      cell: (member) => (
        <div className="flex items-center justify-end gap-1.5">
          <button
            onClick={() => openEdit(member)}
            title="Edit staff details"
            className="p-1.5 rounded-md text-on-surface-variant hover:text-primary hover:bg-primary/10 transition-colors"
          >
            <Pencil className="w-4 h-4" />
          </button>
          {member.is_active ? (
            <button
              onClick={() => setDeactivatingStaff(member)}
              disabled={submitting}
              title="Deactivate account"
              className="p-1.5 rounded-md text-on-surface-variant hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-40"
            >
              <UserX className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={() => activate(member)}
              disabled={submitting}
              title="Reactivate account"
              className="p-1.5 rounded-md text-on-surface-variant hover:text-emerald-600 hover:bg-emerald-50 transition-colors disabled:opacity-40"
            >
              <UserCheck className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Management"
        subtitle="Create staff accounts, update permitted details, and control who can sign in."
        badge={<StatusBadge status="active" label="Admin only" />}
        actions={
          <>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search staff"
              className="h-9 w-48 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[13px] text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
            <button
              onClick={openCreate}
              className="h-9 px-4 rounded-lg bg-primary text-white font-medium text-[13px] hover:bg-primary/95 transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Add Staff
            </button>
          </>
        }
      />

      {isError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-[13px] text-rose-800">
          Could not load staff accounts. Please try again later.
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={visibleStaff}
          keyExtractor={(member) => member.id}
          isLoading={isLoading}
          emptyTitle={search ? 'No matching staff' : 'No staff accounts yet'}
          emptyDescription={
            search ? 'Try a different name or email address.' : 'Create a staff account to get started.'
          }
        />
      )}

      {/* Create staff drawer */}
      <Drawer
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create staff account"
        subtitle="Staff can sign in and use operational tools. Role is always Staff."
        footer={
          <>
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="h-9 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[13px] text-on-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="staff-create-form"
              disabled={submitting}
              className="h-9 px-4 rounded-lg bg-primary text-white font-medium text-[13px] disabled:opacity-50"
            >
              {submitting ? 'Creating…' : 'Create account'}
            </button>
          </>
        }
      >
        {formError && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[12px]">
            {formError}
          </div>
        )}
        <form id="staff-create-form" onSubmit={createForm.handleSubmit(onSubmitCreate)} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-on-surface mb-1">Email address</label>
            <input
              type="email"
              {...createForm.register('email')}
              className="w-full h-9 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[13px] text-on-surface"
            />
            {createForm.formState.errors.email && (
              <p className="mt-1 text-rose-600 text-[11px]">{createForm.formState.errors.email.message}</p>
            )}
          </div>
          <div>
            <label className="block text-[12px] font-medium text-on-surface mb-1">Full name</label>
            <input
              {...createForm.register('full_name')}
              className="w-full h-9 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[13px] text-on-surface"
            />
            {createForm.formState.errors.full_name && (
              <p className="mt-1 text-rose-600 text-[11px]">{createForm.formState.errors.full_name.message}</p>
            )}
          </div>
          <div>
            <label className="block text-[12px] font-medium text-on-surface mb-1">Temporary password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                {...createForm.register('password')}
                className="w-full h-9 px-3 pr-10 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[13px] text-on-surface"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="mt-1 text-[11px] text-on-surface-variant">
              At least 12 characters with a letter and a number. Share it privately with the staff member.
            </p>
            {createForm.formState.errors.password && (
              <p className="mt-1 text-rose-600 text-[11px]">{createForm.formState.errors.password.message}</p>
            )}
          </div>
          <div>
            <label className="block text-[12px] font-medium text-on-surface mb-1">Confirm password</label>
            <input
              type="password"
              autoComplete="new-password"
              {...createForm.register('confirm_password')}
              className="w-full h-9 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[13px] text-on-surface"
            />
            {createForm.formState.errors.confirm_password && (
              <p className="mt-1 text-rose-600 text-[11px]">
                {createForm.formState.errors.confirm_password.message}
              </p>
            )}
          </div>
        </form>
      </Drawer>

      {/* Edit staff drawer */}
      <Drawer
        isOpen={!!editingStaff}
        onClose={() => setEditingStaff(null)}
        title="Edit staff account"
        subtitle={editingStaff?.email}
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditingStaff(null)}
              className="h-9 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[13px] text-on-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="staff-edit-form"
              disabled={submitting}
              className="h-9 px-4 rounded-lg bg-primary text-white font-medium text-[13px] disabled:opacity-50"
            >
              {submitting ? 'Saving…' : 'Save changes'}
            </button>
          </>
        }
      >
        {formError && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[12px]">
            {formError}
          </div>
        )}
        <form id="staff-edit-form" onSubmit={editForm.handleSubmit(onSubmitEdit)} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-on-surface mb-1">Full name</label>
            <input
              {...editForm.register('full_name')}
              className="w-full h-9 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[13px] text-on-surface"
            />
            {editForm.formState.errors.full_name && (
              <p className="mt-1 text-rose-600 text-[11px]">{editForm.formState.errors.full_name.message}</p>
            )}
          </div>
          <div className="rounded-lg bg-surface-container-low p-3 text-[12px] text-on-surface-variant">
            Email addresses and roles cannot be changed here. Use the account status controls in the
            table to block or restore sign-in access.
          </div>
        </form>
      </Drawer>

      {/* Deactivation confirmation */}
      <Modal
        isOpen={!!deactivatingStaff}
        onClose={() => setDeactivatingStaff(null)}
        title="Deactivate staff account?"
        description={deactivatingStaff ? `${deactivatingStaff.full_name} · ${deactivatingStaff.email}` : undefined}
        footer={
          <>
            <button
              onClick={() => setDeactivatingStaff(null)}
              className="h-9 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-[13px] text-on-surface"
            >
              Cancel
            </button>
            <button
              onClick={confirmDeactivate}
              disabled={submitting}
              className="h-9 px-4 rounded-lg bg-rose-600 text-white font-medium text-[13px] hover:bg-rose-700 disabled:opacity-50"
            >
              {submitting ? 'Deactivating…' : 'Deactivate account'}
            </button>
          </>
        }
      >
        <div className="flex items-start gap-3 p-3 rounded-lg bg-amber-50 border border-amber-200">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-[13px] text-amber-900">
            This immediately blocks sign-in and invalidates the account&apos;s active session. You can
            reactivate it later from the staff list.
          </p>
        </div>
      </Modal>
    </div>
  );
};
