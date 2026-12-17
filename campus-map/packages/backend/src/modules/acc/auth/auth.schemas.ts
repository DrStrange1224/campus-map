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
