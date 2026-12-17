import { z } from 'zod';

export const registerRequestSchema = z.object({
  username: z.string(),
  password: z.string(),
  display_name: z.string().optional(),
});

export const loginRequestSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
  captcha_token: z.string().optional(),
});

export const refreshTokenRequestSchema = z.object({
  refresh_token: z.string().min(1),
});

export const logoutRequestSchema = refreshTokenRequestSchema;

export const changePasswordRequestSchema = z.object({
  current_password: z.string().min(1),
  /** Пустой новый пароль обрабатывается политикой как WEAK_PASSWORD. */
  new_password: z.string(),
});

const privacyPatchSchema = z.object({
  show_faculty: z.boolean().optional(),
  show_course: z.boolean().optional(),
  show_activity: z.boolean().optional(),
});

export const updateProfileRequestSchema = z.object({
  display_name: z
    .string()
    .refine(
      (value) => value.trim().length >= 1 && value.trim().length <= 50,
      'display_name: от 1 до 50 символов',
    )
    .optional(),
  faculty: z.string().max(100).nullable().optional(),
  course: z.number().int().min(1).max(10).nullable().optional(),
  avatar_url: z.string().max(500).nullable().optional(),
  privacy_settings: privacyPatchSchema.optional(),
});
