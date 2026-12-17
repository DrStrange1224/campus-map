import type { Timestamp } from '../base';

/**
 * Коды ошибок API (lab2.md, «Коды ошибок»).
 * Значение code — часть стабильного контракта.
 */
export const API_ERROR_CODES = [
  'BAD_REQUEST',
  'INVALID_CREDENTIALS',
  'TOKEN_EXPIRED',
  'TOKEN_INVALID',
  'REFRESH_TOKEN_INVALID',
  'FORBIDDEN_ROLE',
  'USER_BLOCKED',
  'MARKER_NOT_FOUND',
  'COMMENT_NOT_FOUND',
  'USERNAME_TAKEN',
  'ALREADY_REPORTED',
  'MARKER_EXPIRED',
  'VALIDATION_ERROR',
  'WEAK_PASSWORD',
  'TYPE_IMMUTABLE',
  'PARENT_MARKER_MISMATCH',
  'PHOTO_NOT_UPLOADED',
  'ACCOUNT_LOCKED',
  'CAPTCHA_REQUIRED',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** HTTP-статус, соответствующий каждому коду ошибки. */
export const ERROR_HTTP_STATUS: Record<ApiErrorCode, number> = {
  BAD_REQUEST: 400,
  INVALID_CREDENTIALS: 401,
  TOKEN_EXPIRED: 401,
  TOKEN_INVALID: 401,
  REFRESH_TOKEN_INVALID: 401,
  FORBIDDEN_ROLE: 403,
  USER_BLOCKED: 403,
  MARKER_NOT_FOUND: 404,
  COMMENT_NOT_FOUND: 404,
  USERNAME_TAKEN: 409,
  ALREADY_REPORTED: 409,
  MARKER_EXPIRED: 409,
  VALIDATION_ERROR: 422,
  WEAK_PASSWORD: 422,
  TYPE_IMMUTABLE: 422,
  PARENT_MARKER_MISMATCH: 422,
  PHOTO_NOT_UPLOADED: 422,
  ACCOUNT_LOCKED: 423,
  CAPTCHA_REQUIRED: 429,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

/**
 * Детализация ошибки по конкретному полю (только для 422 VALIDATION_ERROR).
 * Пример code: REQUIRED.
 */
export interface ProblemFieldError {
  field: string;
  code: string;
  message: string;
}

/**
 * Тело ответа при ошибке (RFC 7807 + расширения Campus Map).
 * Обязательны type, title, status, code, request_id;
 * detail и fields опциональны. fields — только для 422.
 * Для 429 и 423 сервер возвращает заголовок Retry-After в секундах.
 */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  code: ApiErrorCode;
  request_id: string;
  detail?: string;
  fields?: ProblemFieldError[];
}

/** Дополнительные данные, которые сервер может вернуть вместе с ошибкой. */
export interface ProblemResponseMeta {
  /** Заголовок Retry-After для 429 и 423. */
  retry_after_seconds?: number;
  /** Момент разблокировки аккаунта для 423 ACCOUNT_LOCKED. */
  locked_until?: Timestamp;
}

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && (API_ERROR_CODES as readonly string[]).includes(value);
}

export function isProblemDetails(value: unknown): value is ProblemDetails {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<ProblemDetails>;
  return (
    typeof candidate.type === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.status === 'number' &&
    isApiErrorCode(candidate.code) &&
    typeof candidate.request_id === 'string'
  );
}
