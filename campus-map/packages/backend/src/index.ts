import { API_BASE_URL, API_PREFIX, ROUTES } from '@campus-map/shared';

/**
 * Заготовка пакета бэкенда.
 * Здесь появится модульный монолит на NestJS (ADR-001) с модулями ACC, GEODATA,
 * CONTENT, MOD, RT и реализацией сервисных интерфейсов из @campus-map/shared.
 */
export const backendContract = {
  apiBaseUrl: API_BASE_URL,
  apiPrefix: API_PREFIX,
  healthPath: ROUTES.system.health,
} as const;

export type BackendContract = typeof backendContract;
