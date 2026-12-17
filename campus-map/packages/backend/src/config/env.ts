import { z } from 'zod';
import { DEFAULT_BIND_HOST, DEFAULT_API_PORT } from '@campus-map/shared';

const DEV_JWT_SECRET = 'dev-only-secret-change-me-0123456789abcdef';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** 0.0.0.0 по умолчанию — сервер доступен по LAN IP для PoC. */
  HOST: z.string().min(1).default(DEFAULT_BIND_HOST),
  PORT: z.coerce.number().int().min(1).max(65535).default(DEFAULT_API_PORT),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgres://campus_map:campus_map@localhost:5432/campus_map'),
  JWT_SECRET: z.string().min(32).default(DEV_JWT_SECRET),
  /** Comma-separated list of allowed CORS origins; "*" allows any origin for local PoC. */
  CORS_ORIGINS: z.string().default('*'),
  /** Каталог локального хранилища загруженных файлов для PoC. */
  UPLOAD_DIR: z.string().min(1).default('uploads'),
  /** Публичный базовый URL файлов; пусто — относительные ссылки /api/v1/uploads/... */
  UPLOAD_PUBLIC_URL: z.string().default(''),
  /** Публичный WebSocket URL; пусто — вычисляется из HOST/PORT (ws://host:port/ws). */
  REALTIME_PUBLIC_URL: z.string().default(''),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const env = envSchema.parse(raw);
  if (env.NODE_ENV === 'production' && env.JWT_SECRET === DEV_JWT_SECRET) {
    throw new Error('JWT_SECRET must be overridden with a non-default value in production');
  }
  return env;
}
