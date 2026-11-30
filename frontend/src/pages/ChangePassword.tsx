import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Eye, EyeOff, AlertCircle, ShieldCheck } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { useAuth } from '../hooks/useAuth';
import {
  passwordChangeSchema,
  type PasswordChangeForm,
} from '../utils/accountSchemas';
import { canChangeOwnPassword } from '../utils/staffRbac';

export const ChangePassword: React.FC = () => {
  const { user, changePassword } = useAuth();
  const navigate = useNavigate();
  const [showPasswords, setShowPasswords] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PasswordChangeForm>({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: { current_password: '', new_password: '', confirm_password: '' },
  });

  if (!canChangeOwnPassword(user?.role)) return <Navigate to="/login" replace />;

  const onSubmit = async (values: PasswordChangeForm) => {
    if (submitting) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await changePassword(
        values.current_password,
        values.new_password,
        values.confirm_password,
      );
      reset({ current_password: '', new_password: '', confirm_password: '' });
      navigate('/login', {
        replace: true,
        state: { notice: 'Password updated. Please sign in again with your new password.' },
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not change the password');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full h-10 px-3 rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-on-surface text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all';

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader
        title="Change Password"
        subtitle="Update your account password. You will be signed out and asked to sign in again."
      />

      <div className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-6 shadow-xs">
        {formError && (
          <div className="mb-5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[13px] flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          <div>
            <label className="block text-[12px] font-medium text-on-surface mb-1">Current password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPasswords ? 'text' : 'password'}
                autoComplete="current-password"
                {...register('current_password')}
                className={`${inputClass} pl-9`}
              />
            </div>
            {errors.current_password && (
              <p className="mt-1 text-rose-600 text-[11px]">{errors.current_password.message}</p>
            )}
          </div>

          <div>
            <label className="block text-[12px] font-medium text-on-surface mb-1">New password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                {...register('new_password')}
                className={`${inputClass} pl-9 pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPasswords((value) => !value)}
                aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
              >
                {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="mt-1 text-[11px] text-on-surface-variant">
              Use at least 12 characters, including a letter and a number. Avoid passwords used elsewhere.
            </p>
            {errors.new_password && (
              <p className="mt-1 text-rose-600 text-[11px]">{errors.new_password.message}</p>
            )}
          </div>

          <div>
            <label className="block text-[12px] font-medium text-on-surface mb-1">Confirm new password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                {...register('confirm_password')}
                className={`${inputClass} pl-9`}
              />
            </div>
            {errors.confirm_password && (
              <p className="mt-1 text-rose-600 text-[11px]">{errors.confirm_password.message}</p>
            )}
          </div>

          <div className="flex items-start gap-3 p-3 rounded-lg bg-surface-container-low border border-outline-variant/20">
            <ShieldCheck className="w-5 h-5 text-secondary shrink-0 mt-0.5" />
            <p className="text-[12px] text-on-surface-variant">
              Your current password is verified before any change is saved. Passwords are hashed and
              never stored or displayed in plain text.
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="h-10 px-5 rounded-lg bg-primary text-white font-medium text-[13px] hover:bg-primary/95 disabled:opacity-50"
          >
            {submitting ? 'Updating password…' : 'Update password'}
          </button>
        </form>
      </div>
    </div>
  );
};
