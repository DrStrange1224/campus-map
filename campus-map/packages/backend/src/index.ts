import {
  API_BASE_URL,
  API_PREFIX,
  HEALTH_PATH,
  REALTIME_URL,
  ROUTES,
} from '@campus-map/shared';

export { API_BASE_URL, API_PREFIX, REALTIME_URL, ROUTES };

/**
 * Публичный вход пакета бэкенда: приложение NestJS и его конфигурация.
 * Значения по умолчанию рассчитаны на локальный HTTP PoC (localhost/LAN IP).
 */
export const backendContract = {
  apiBaseUrl: API_BASE_URL,
  apiPrefix: API_PREFIX,
  realtimeUrl: REALTIME_URL,
  healthPath: HEALTH_PATH,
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
export * from './modules/acc/auth/auth.module';
export * from './modules/acc/auth/auth.service';
export * from './modules/acc/auth/auth.repository';
export * from './modules/acc/auth/password-hasher.service';
export * from './modules/acc/auth/jwt-auth.guard';
export * from './modules/acc/auth/captcha-verifier';
export * from './modules/acc/users.repository';
export * from './modules/acc/users.service';
export * from './modules/acc/user.mapper';
export * from './modules/geodata/geo.module';
export * from './modules/geodata/geo.service';
export * from './modules/geodata/geo.repository';
export * from './modules/geodata/geo-lookup.service';
export * from './modules/geodata/geo.schemas';
export * from './modules/geodata/geo.controller';
export * from './modules/content/uploads/uploads.module';
export * from './modules/content/uploads/uploads.service';
export * from './modules/content/uploads/uploads.controller';
export * from './modules/content/uploads/uploads.schemas';
export * from './modules/content/markers/markers.module';
export * from './modules/content/markers/markers.service';
export * from './modules/content/markers/markers.repository';
export * from './modules/content/markers/markers.controller';
export * from './modules/content/markers/markers.schemas';
export * from './modules/content/notifications/notifications.module';
export * from './modules/content/notifications/notifications.service';
export * from './modules/content/notifications/notifications.repository';
export * from './modules/content/notifications/notifications.controller';
export * from './modules/content/comments/comments.module';
export * from './modules/content/comments/comments.service';
export * from './modules/content/comments/comments.repository';
export * from './modules/content/comments/comments.controller';
export * from './modules/mod/mod.module';
export * from './modules/mod/mod.schemas';
export * from './modules/mod/reports.repository';
export * from './modules/mod/reports.service';
export * from './modules/mod/reports.controller';
export * from './modules/mod/moderation.repository';
export * from './modules/mod/moderation.service';
export * from './modules/mod/moderation.controller';
export * from './modules/rt/realtime.module';
export * from './modules/rt/realtime.service';
export * from './modules/rt/realtime-tickets.repository';
export * from './modules/rt/realtime.gateway';
export * from './modules/rt/realtime.controller';
export * from './common/http/etag';
export * from './modules/health/health.module';
export * from './modules/health/health.controller';
export * from './openapi/openapi.document';
export * from './openapi/openapi.controller';
export * from './openapi/openapi.module';
export * from './common/auth/current-viewer.decorator';
export * from './common/auth/public.decorator';
export * from './common/rate-limit/rate-limit.module';
export * from './common/rate-limit/rate-limit.service';
export * from './common/rate-limit/rate-limit.interceptor';
