export { API_BASE_URL, API_PREFIX, ROUTES } from '@campus-map/shared';

/**
 * Публичный вход пакета бэкенда: приложение NestJS и его конфигурация.
 */
export const backendContract = {
  apiBaseUrl: 'https://api.campus-map.ru/api/v1',
  apiPrefix: '/api/v1',
  healthPath: '/health',
} as const;

export type BackendContract = typeof backendContract;

export * from './app.module';
export * from './app.setup';
export * from './config/app-config.module';
export * from './config/app-config.service';
export * from './config/env';
export * from './common/http/app-exception';
export * from './common/http/problem-details.filter';
export * from './common/http/zod-validation.pipe';
export * from './common/request-context/request-context.module';
export * from './common/request-context/request-context.service';
export * from './common/request-context/request-context.middleware';
export * from './database/database.module';
export * from './database/database.service';
export * from './database/migrate';
export * from './modules/health/health.module';
export * from './modules/health/health.controller';
