import { describe, expect, it } from 'vitest';
import { validateEnv } from '../src/config/env';

describe('validateEnv', () => {
  it('для локального HTTP PoC слушает 0.0.0.0:3000 и разрешает CORS', () => {
    const env = validateEnv({});
    expect(env.HOST).toBe('0.0.0.0');
    expect(env.PORT).toBe(3000);
    expect(env.CORS_ORIGINS).toBe('*');
  });

  it('в production требует собственный JWT_SECRET', () => {
    expect(() => validateEnv({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
    expect(
      validateEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'x'.repeat(32),
      }).JWT_SECRET,
    ).toHaveLength(32);
  });
});
