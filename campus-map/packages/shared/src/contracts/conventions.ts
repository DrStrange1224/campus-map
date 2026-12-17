/**
 * Общие транспортные соглашения API (lab2.md, «Общие соглашения»).
 */

export const API_VERSION = 'v1' as const;
export const API_PREFIX = '/api/v1' as const;
export const API_BASE_URL = 'https://api.campus-map.ru/api/v1' as const;
export const REALTIME_URL = 'wss://api.campus-map.ru/ws' as const;
export const OPENAPI_PATH = '/api/v1/openapi.json' as const;

export const HEALTH_PATH = '/health' as const;
export const METRICS_PATH = '/metrics' as const;

export const CONTENT_TYPE_JSON = 'application/json' as const;
export const CONTENT_TYPE_PROBLEM = 'application/problem+json' as const;
export const AUTH_SCHEME = 'Bearer' as const;

/** Имена HTTP-заголовков, зафиксированные контрактом. */
export const HEADERS = {
  authorization: 'Authorization',
  idempotencyKey: 'Idempotency-Key',
  requestId: 'X-Request-Id',
  etag: 'ETag',
  ifNoneMatch: 'If-None-Match',
  cacheControl: 'Cache-Control',
  retryAfter: 'Retry-After',
  sunset: 'Sunset',
} as const;

export type HeaderName = (typeof HEADERS)[keyof typeof HEADERS];

/** Заголовки кэширования геоданных (/buildings, /floors, /pois). */
export const CACHE_CONTROL = {
  geo: 'public, max-age=3600',
} as const;

/** Правила именования и форматов, которые должны соблюдать обе стороны. */
export const API_CONVENTIONS = {
  transport: 'HTTPS, TLS 1.2+',
  bodyContentType: CONTENT_TYPE_JSON,
  fieldNaming: 'snake_case',
  idFormat: 'UUID v4',
  timestampFormat: 'RFC 3339 UTC (Z)',
  coordinateSystem: 'WGS84 (lat, lon); PostGIS SRID 4326',
  errorFormat: 'RFC 7807 application/problem+json',
  versioning: 'prefix /v1; breaking changes only in /v2; Sunset header for deprecated endpoints',
  pagination: 'cursor: ?limit=<1..100>&cursor=<opaque>',
  sorting: 'recent (default) | top | distance (requires near)',
  idempotency: 'Idempotency-Key on POST /markers, 24h replay window',
  requestTracing: 'X-Request-Id is accepted from client and always echoed',
  openapi: 'OpenAPI 3.1 generated from DTO, published at /api/v1/openapi.json',
} as const;
