/**
 * Публичные экспорты веб-клиента Campus Map.
 * Точка входа приложения — `src/main.tsx` (Vite). Этот файл переэкспортирует
 * ключевые части клиента для интеграций и проверок.
 */
export { default as App } from './App';
export {
  ApiError,
  MockCampusApi,
  api,
  createHttpCampusApi,
  errorMessage,
  makeProblem,
} from './api';
export type {
  CampusApi,
  DemoApi,
  RealtimeHandlers,
  RealtimeStatus,
} from './api/types';
export {
  createTranslator,
  describeApiError,
  isTranslationKey,
  translate,
  TRANSLATIONS,
} from './i18n';
export type { Lang, Translate, TranslationKey } from './i18n';
export {
  DEFAULT_FILTERS,
  activeFiltersCount,
  allTypes,
  buildMarkerQuery,
  emptyDraft,
} from './types';
export type { MapFilters, MapFocus, MarkerDraft, Screen, TimePeriod } from './types';
