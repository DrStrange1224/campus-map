import type { PointDto, Timestamp, Uuid } from '../base';
import type { ContentStatus, MarkerType } from '../enums';
import type { UserBriefDto } from './users';

export interface MarkerPhotoDto {
  id: Uuid;
  /** Подписанная CDN-ссылка, TTL 1 ч. */
  url: string;
  sort_order: number;
}

export interface MarkerDto {
  id: Uuid;
  type: MarkerType;
  text: string;
  location: PointDto;
  status: ContentStatus;
  author: UserBriefDto;
  photos: MarkerPhotoDto[];
  event_starts_at: Timestamp | null;
  question_deadline: Timestamp | null;
  incident_is_dangerous: boolean | null;
  resolved_at: Timestamp | null;
  /** Вычисляется сервером по типу метки. */
  expires_at: Timestamp;
  /** expires_at <= now(). */
  is_expired: boolean;
  likes_count: number;
  liked_by_me: boolean;
  comments_count: number;
  /** Заполняется только при запросе с near (FR-07). */
  distance_m: number | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

/** Ссылка на загруженный в S3 объект при создании/редактировании метки. */
export interface PhotoUploadRef {
  storage_key: string;
  sort_order: number;
}

/** Тело POST /markers (FR-09, FR-10, FR-11). */
export interface CreateMarkerCommand {
  type: MarkerType;
  text: string;
  location: PointDto;
  event_starts_at?: Timestamp;
  question_deadline?: Timestamp;
  incident_is_dangerous?: boolean;
  photos?: PhotoUploadRef[];
}

/** Тело PATCH /markers/{id}; type изменить нельзя (FR-09). */
export interface UpdateMarkerCommand {
  text?: string;
  location?: PointDto;
  event_starts_at?: Timestamp;
  question_deadline?: Timestamp;
  incident_is_dangerous?: boolean;
  photos?: PhotoUploadRef[];
}

/** Результат POST/DELETE /markers/{id}/likes (FR-16). */
export interface MarkerLikeDto {
  likes_count: number;
  liked_by_me: boolean;
}
