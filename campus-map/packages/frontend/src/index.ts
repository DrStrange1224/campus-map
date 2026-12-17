import { API_BASE_URL, ROUTES } from '@campus-map/shared';

/**
 * Заготовка пакета фронтенда.
 * Здесь появятся веб-клиент (React) и мобильный (React Native); оба используют
 * DTO, маршруты API и realtime-протокол из @campus-map/shared.
 */
export const frontendContract = {
  apiBaseUrl: API_BASE_URL,
  markersPath: ROUTES.markers.list,
} as const;

export type FrontendContract = typeof frontendContract;
