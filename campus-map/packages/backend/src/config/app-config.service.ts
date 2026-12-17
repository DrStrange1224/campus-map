import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from './env';

/**
 * Типизированный доступ к проверенной конфигурации окружения.
 */
@Injectable()
export class AppConfigService {
  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}

  get nodeEnv(): Env['NODE_ENV'] {
    return this.config.getOrThrow<Env['NODE_ENV']>('NODE_ENV');
  }

  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }

  get host(): string {
    return this.config.getOrThrow<string>('HOST');
  }

  get port(): number {
    return this.config.getOrThrow<number>('PORT');
  }

  get databaseUrl(): string {
    return this.config.getOrThrow<string>('DATABASE_URL');
  }

  get jwtSecret(): string {
    return this.config.getOrThrow<string>('JWT_SECRET');
  }

  get uploadDir(): string {
    return this.config.getOrThrow<string>('UPLOAD_DIR');
  }

  get uploadPublicUrl(): string {
    return this.config.getOrThrow<string>('UPLOAD_PUBLIC_URL').replace(/\/+$/, '');
  }

  get realtimePublicUrl(): string {
    return this.config.getOrThrow<string>('REALTIME_PUBLIC_URL').trim();
  }

  get corsOrigins(): string[] {
    return this.config
      .getOrThrow<string>('CORS_ORIGINS')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  }
}
