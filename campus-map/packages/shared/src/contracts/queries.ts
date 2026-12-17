import type { Bbox, Timestamp, Uuid } from '../base';
import type { MarkerRadiusM, ReportStatus, SortOrder } from '../enums';

/** Общие query-параметры курсорной пагинации. */
export interface PaginationParams {
  limit?: number;
  cursor?: string;
}

/** GET /search?q=<...>&limit=<...> (FR-06). */
export interface SearchQuery extends PaginationParams {
  /** Не менее 3 символов. */
  q: string;
  /** Не более 20. */
  limit?: number;
}

/** GET /pois. */
export interface PoiListQuery extends PaginationParams {
  /** Строка bbox в формате, определённом контрактом геоданных. */
  bbox?: string;
  building_id?: Uuid;
  floor_id?: Uuid;
  category?: string;
}

/** GET /markers (FR-05, FR-07, FR-12, FR-13). */
export interface ListMarkersParams extends PaginationParams {
  /** "minLat,minLon,maxLat,maxLon"; взаимоисключающий с near. */
  bbox?: string;
  /** "lat,lon"; используется вместе с radius. */
  near?: string;
  /** 100 | 300 | 1000 м; имеет смысл только вместе с near. */
  radius?: MarkerRadiusM;
  /** Список типов через запятую: event,question,incident,announcement. */
  type?: string;
  from?: Timestamp;
  to?: Timestamp;
  author_id?: Uuid;
  sort?: SortOrder;
  /** Только модератор: показать скрытые метки. */
  include_hidden?: boolean;
  /** Архив: включить истёкшие метки. */
  include_expired?: boolean;
}

/** GET /notifications. */
export interface NotificationListQuery extends PaginationParams {
  unread_only?: boolean;
}

/** GET /moderation/queue. */
export interface ModerationQueueQuery extends PaginationParams {
  status?: ReportStatus;
}

/** Тип для сервисного слоя: bbox как кортеж чисел. */
export interface BboxQuery {
  bbox?: Bbox;
}
