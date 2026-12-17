import type { MarkerRadiusM, UploadPurpose } from '../enums';

/**
 * Ограничения, временные окна и лимиты (lab2.md, «Ограничения размеров и частоты»,
 * разделы аутентификации, меток, загрузок и realtime).
 */

export const PAGINATION = {
  defaultLimit: 20,
  minLimit: 1,
  maxLimit: 100,
} as const;

export const SEARCH_POLICY = {
  minQueryLength: 3,
  maxResults: 20,
} as const;

export const USERNAME_POLICY = {
  minLength: 3,
  maxLength: 32,
  /** Проверяется после приведения к нижнему регистру. */
  pattern: /^[a-z0-9._-]+$/,
} as const;

export const PASSWORD_POLICY = {
  minLength: 8,
  maxLength: 72,
  mustDifferFromUsername: true,
} as const;

export const PROFILE_LIMITS = {
  displayNameMinLength: 1,
  displayNameMaxLength: 50,
} as const;

export const MARKER_LIMITS = {
  textMinLength: 1,
  textMaxLength: 2000,
  maxPhotos: 5,
  photoMaxBytes: 5 * 1024 * 1024,
  /** event_starts_at: в будущем, не дальше 1 года. */
  eventHorizonDays: 365,
  /** question_deadline: позже now, не дальше 30 дней. */
  questionHorizonDays: 30,
} as const;

export const COMMENT_LIMITS = {
  textMinLength: 1,
  textMaxLength: 1000,
  maxMentions: 5,
} as const;

export const MARKER_RADIUS_OPTIONS: readonly MarkerRadiusM[] = [100, 300, 1000];

export interface UploadRule {
  contentTypes: readonly string[];
  maxBytes: number;
}

/** Правила для POST /uploads/presign по purpose. */
export const UPLOAD_RULES: Record<UploadPurpose, UploadRule> = {
  marker_photo: {
    contentTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxBytes: 5 * 1024 * 1024,
  },
  avatar: {
    contentTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxBytes: 2 * 1024 * 1024,
  },
  floor_plan: {
    contentTypes: ['image/png', 'image/svg+xml', 'application/pdf'],
    maxBytes: 10 * 1024 * 1024,
  },
};

export const MODERATION_POLICY = {
  /** При 3+ жалобах объект автоматически скрывается (FR-17). */
  autoHideReportThreshold: 3,
} as const;

export const AUTH_POLICY = {
  accessTokenTtlSeconds: 15 * 60,
  refreshTokenTtlDays: 30,
  realtimeTicketTtlSeconds: 60,
  maxFailedLogins: 5,
  lockDurationMinutes: 15,
  ipLoginAttemptsPerMinuteBeforeCaptcha: 100,
  /** Смена пароля завершает все сессии, кроме текущей. */
  revokeOtherSessionsOnPasswordChange: true,
} as const;

export const RATE_LIMITS = {
  writesPerMinutePerUser: 30,
  readsPerMinutePerUser: 300,
  wsConnectionsPerUser: 10,
  wsRoomsPerUser: 100,
  wsMessagesPerSecond: 20,
} as const;

export const CACHE_POLICY = {
  idempotencyKeyTtlHours: 24,
  geoMaxAgeSeconds: 3600,
  markerPhotoUrlTtlSeconds: 3600,
} as const;

export const REALTIME_POLICY = {
  heartbeatIntervalMs: 20_000,
  heartbeatTimeoutMs: 45_000,
  /** Экспоненциальная задержка переподключения с потолком 3 с (FR-12). */
  reconnectBackoffMs: [500, 1000, 2000, 3000] as const,
  reconnectJitter: true,
  /** Буфер последних событий: не менее 15 минут и не менее 10 000 событий. */
  sequenceBufferTtlMs: 15 * 60 * 1000,
  sequenceBufferMinEvents: 10_000,
} as const;
