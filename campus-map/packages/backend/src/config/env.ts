import { z } from 'zod';

const DEV_JWT_SECRET = 'dev-only-secret-change-me-0123456789abcdef';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgres://campus_map:campus_map@localhost:5432/campus_map'),
  JWT_SECRET: z.string().min(32).default(DEV_JWT_SECRET),
  /** Comma-separated list of allowed CORS origins; empty means same-origin only. */
  CORS_ORIGINS: z.string().default(''),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const env = envSchema.parse(raw);
  if (env.NODE_ENV === 'production' && env.JWT_SECRET === DEV_JWT_SECRET) {
    throw new Error('JWT_SECRET must be overridden with a non-default value in production');
  }
  return env;
}
