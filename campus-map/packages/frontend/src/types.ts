import type {
  CommentDto,
  ListMarkersParams,
  MarkerDto,
  MarkerType,
  PointDto,
  SortOrder,
  MarkerRadiusM,
} from '@campus-map/shared';
import { PAGINATION } from '@campus-map/shared';
import { CAMPUS_CENTER } from './api/mockData';
import { formatPoint } from './utils/geo';

export type Screen =
  | 'login'
  | 'register'
  | 'map'
  | 'search'
  | 'add'
  | 'details'
  | 'filters'
  | 'notifications'
  | 'profile'
  | 'moderation'
  | 'buildings';

export type TimePeriod = 'all' | '1h' | '6h' | '1d';

export interface MapFilters {
  types: Record<MarkerType, boolean>;
  time: TimePeriod;
  radius: MarkerRadiusM;
  sort: SortOrder;
  includeExpired: boolean;
}

export const DEFAULT_FILTERS: MapFilters = {
  types: { event: true, question: true, incident: true, announcement: true },
  time: 'all',
  radius: 300,
  sort: 'recent',
  includeExpired: false,
};

export function allTypes(filters: MapFilters): boolean {
  return (Object.keys(filters.types) as MarkerType[]).every((key) => filters.types[key]);
}

/** Количество активных фильтров (для бейджа на кнопке). */
export function activeFiltersCount(filters: MapFilters): number {
  let count = 0;
  for (const key of Object.keys(filters.types) as MarkerType[]) {
    if (!filters.types[key]) count += 1;
  }
  if (filters.time !== 'all') count += 1;
  if (filters.radius !== 300) count += 1;
  if (filters.sort !== 'recent') count += 1;
  if (filters.includeExpired) count += 1;
  return count;
}

const PERIOD_MS: Record<Exclude<TimePeriod, 'all'>, number> = {
  '1h': 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '1d': 24 * 60 * 60 * 1000,
};

/**
 * Преобразует UI-фильтры в query-параметры GET /markers (общие контракты).
 * Всегда передаёт near (центр кампуса / «я»), чтобы работали radius и distance.
 */
export function buildMarkerQuery(
  filters: MapFilters,
  options: { now?: number; origin?: PointDto } = {},
): ListMarkersParams | null {
  const selected = (Object.keys(filters.types) as MarkerType[]).filter((key) => filters.types[key]);
  if (selected.length === 0) return null;

  const origin = options.origin ?? CAMPUS_CENTER;
  const query: ListMarkersParams = {
    near: `${origin.lat},${origin.lon}`,
    radius: filters.radius,
    sort: filters.sort,
    limit: PAGINATION.maxLimit,
  };
  if (selected.length !== 4) query.type = selected.join(',');
  if (filters.time !== 'all') {
    const now = options.now ?? Date.now();
    query.from = new Date(now - PERIOD_MS[filters.time]).toISOString();
  }
  if (filters.includeExpired) query.include_expired = true;
  return query;
}

export interface MarkerSummary {
  id: string;
  type: MarkerType;
  text: string;
  location: PointDto;
  likes_count: number;
  liked_by_me: boolean;
  distance_m: number | null;
  created_at: string;
  resolved_at: string | null;
  status: MarkerDto['status'];
  is_expired?: boolean;
}

export interface DraftPhoto {
  storage_key: string;
  /** Локальный object URL для превью (не сохраняется). */
  preview?: string;
}

export interface MarkerDraft {
  type: MarkerType | null;
  text: string;
  location: PointDto | null;
  /** Значение input[type=datetime-local] (локальное время). */
  eventAt: string;
  deadline: string;
  dangerous: boolean | null;
  photos: DraftPhoto[];
  errors: Record<string, string>;
}

export function emptyDraft(): MarkerDraft {
  return {
    type: null,
    text: '',
    location: null,
    eventAt: '',
    deadline: '',
    dangerous: null,
    photos: [],
    errors: {},
  };
}

export interface MapFocus {
  location: PointDto;
  title: string;
  subtitle?: string;
}

export interface CommentThread {
  root: CommentDto;
  replies: CommentDto[];
}
