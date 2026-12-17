import type { AuthResult, MarkerType, SortOrder } from '@campus-map/shared';
import { MARKER_RADIUS_OPTIONS, MARKER_TYPES, SORT_ORDERS } from '@campus-map/shared';
import type { Lang } from '../i18n';
import {
  DEFAULT_FILTERS,
  emptyDraft,
  type DraftPhoto,
  type MapFilters,
  type MarkerDraft,
  type TimePeriod,
} from '../types';

const PREFIX = 'campus-map:';

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function loadJson<T>(key: string): T | null {
  if (!storageAvailable()) return null;
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function saveJson(key: string, value: unknown): void {
  if (!storageAvailable()) return;
  try {
    if (value === null || value === undefined) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Переполнение квоты или приватный режим — не критично для UI.
  }
}

export function loadLang(): Lang {
  return loadJson<string>('lang') === 'en' ? 'en' : 'ru';
}

export function saveLang(lang: Lang): void {
  saveJson('lang', lang);
}

const TIME_PERIODS: readonly TimePeriod[] = ['all', '1h', '6h', '1d'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Валидирует сохранённые фильтры и дополняет недостающие поля значениями по умолчанию. */
export function loadFilters(): MapFilters {
  const raw = loadJson<unknown>('filters');
  if (!isRecord(raw)) return structuredClone(DEFAULT_FILTERS);

  const types = { ...DEFAULT_FILTERS.types };
  if (isRecord(raw.types)) {
    for (const type of MARKER_TYPES as readonly MarkerType[]) {
      if (typeof raw.types[type] === 'boolean') types[type] = raw.types[type] as boolean;
    }
  }
  const time = TIME_PERIODS.includes(raw.time as TimePeriod)
    ? (raw.time as TimePeriod)
    : DEFAULT_FILTERS.time;
  const radius = (MARKER_RADIUS_OPTIONS as readonly unknown[]).includes(raw.radius)
    ? (raw.radius as MapFilters['radius'])
    : DEFAULT_FILTERS.radius;
  const sort = (SORT_ORDERS as readonly unknown[]).includes(raw.sort)
    ? (raw.sort as SortOrder)
    : DEFAULT_FILTERS.sort;
  const includeExpired =
    typeof raw.includeExpired === 'boolean' ? raw.includeExpired : DEFAULT_FILTERS.includeExpired;

  return { types, time, radius, sort, includeExpired };
}

export function saveFilters(filters: MapFilters): void {
  saveJson('filters', filters);
}

/** Черновик метки без локальных object URL (они живут только до перезагрузки). */
export function loadDraft(): MarkerDraft {
  const base = emptyDraft();
  const raw = loadJson<unknown>('draft');
  if (!isRecord(raw)) return base;

  const type =
    typeof raw.type === 'string' && (MARKER_TYPES as readonly string[]).includes(raw.type)
      ? (raw.type as MarkerType)
      : null;
  const location =
    isRecord(raw.location) &&
    typeof raw.location.lat === 'number' &&
    typeof raw.location.lon === 'number' &&
    Number.isFinite(raw.location.lat) &&
    Number.isFinite(raw.location.lon)
      ? { lat: raw.location.lat, lon: raw.location.lon }
      : null;
  const photos: DraftPhoto[] = Array.isArray(raw.photos)
    ? raw.photos
        .filter(
          (p): p is { storage_key: string } =>
            isRecord(p) && typeof p.storage_key === 'string' && p.storage_key.length > 0,
        )
        .slice(0, 5)
        .map((p) => ({ storage_key: p.storage_key }))
    : [];

  return {
    type,
    text: typeof raw.text === 'string' ? raw.text.slice(0, 2000) : '',
    location,
    eventAt: typeof raw.eventAt === 'string' ? raw.eventAt : '',
    deadline: typeof raw.deadline === 'string' ? raw.deadline : '',
    dangerous: typeof raw.dangerous === 'boolean' ? raw.dangerous : null,
    photos,
    errors: {},
  };
}

export function saveDraft(draft: MarkerDraft): void {
  saveJson('draft', {
    type: draft.type,
    text: draft.text,
    location: draft.location,
    eventAt: draft.eventAt,
    deadline: draft.deadline,
    dangerous: draft.dangerous,
    photos: draft.photos.map((p) => ({ storage_key: p.storage_key })),
  });
}

export function clearDraft(): void {
  saveJson('draft', null);
}

/** Проверяет, что сохранённая сессия похожа на AuthResult. */
function isAuthResult(value: unknown): value is AuthResult {
  if (!isRecord(value)) return false;
  const user = value.user;
  return (
    isRecord(user) &&
    typeof user.id === 'string' &&
    typeof user.username === 'string' &&
    typeof user.display_name === 'string' &&
    typeof user.role === 'string' &&
    typeof value.access_token === 'string' &&
    typeof value.refresh_token === 'string' &&
    value.token_type === 'Bearer'
  );
}

export function loadAuth(): AuthResult | null {
  const raw = loadJson<unknown>('auth');
  return isAuthResult(raw) ? raw : null;
}

export function saveAuth(auth: AuthResult | null): void {
  saveJson('auth', auth);
}
