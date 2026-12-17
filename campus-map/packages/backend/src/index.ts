import { API_BASE_URL, API_PREFIX, ROUTES } from '@campus-map/shared';

export { API_BASE_URL, API_PREFIX, ROUTES };

/**
 * Публичный вход пакета бэкенда: приложение NestJS и его конфигурация.
 */
export const backendContract = {
  apiBaseUrl: API_BASE_URL,
  apiPrefix: API_PREFIX,
  healthPath: ROUTES.system.health,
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
export * from './modules/health/health.module';
export * from './modules/health/health.controller';
