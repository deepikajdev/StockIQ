import * as z from 'zod';

const strongPassword = z
  .string()
  .min(12, 'Password must be at least 12 characters')
  .refine((value) => new TextEncoder().encode(value).length <= 72, {
    message: 'Password must be at most 72 bytes',
  })
  .refine((value) => /[A-Za-z]/.test(value), {
    message: 'Password must include a letter',
  })
  .refine((value) => /\d/.test(value), {
    message: 'Password must include a number',
  });

export const staffCreateSchema = z
  .object({
    email: z.string().trim().min(1, 'Email address is required').email('Enter a valid email address'),
    full_name: z.string().trim().min(1, 'Full name is required').max(120, 'Full name is too long'),
    password: strongPassword,
    confirm_password: z.string().min(1, 'Confirm the password'),
  })
  .refine((values) => values.password === values.confirm_password, {
    message: 'Password confirmation does not match',
    path: ['confirm_password'],
  });

export const staffEditSchema = z.object({
  full_name: z.string().trim().min(1, 'Full name is required').max(120, 'Full name is too long'),
});

export const passwordChangeSchema = z
  .object({
    current_password: z.string().min(1, 'Current password is required'),
    new_password: strongPassword,
    confirm_password: z.string().min(1, 'Confirm the new password'),
  })
  .refine((values) => values.new_password === values.confirm_password, {
    message: 'New password confirmation does not match',
    path: ['confirm_password'],
  });

export type StaffCreateForm = z.infer<typeof staffCreateSchema>;
export type StaffEditForm = z.infer<typeof staffEditSchema>;
export type PasswordChangeForm = z.infer<typeof passwordChangeSchema>;
