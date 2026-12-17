/**
 * Общие транспортные соглашения API (lab2.md, «Общие соглашения»).
 *
 * Для production действует HTTPS/TLS 1.2+, но локальный PoC и тестирование
 * в LAN работают по обычному HTTP/WS на IP или localhost без домена.
 */

export const API_VERSION = 'v1' as const;
export const API_PREFIX = '/api/v1' as const;
export const DEFAULT_API_PORT = 3000 as const;
export const DEFAULT_BIND_HOST = '0.0.0.0' as const;
export const OPENAPI_PATH = '/api/v1/openapi.json' as const;

export const LOCAL_API_BASE_URL = 'http://localhost:3000/api/v1' as const;
export const LOCAL_REALTIME_URL = 'ws://localhost:3000/ws' as const;

/** Адреса production-развёртывания (используются после появления домена и TLS). */
export const PRODUCTION_API_BASE_URL = 'https://api.campus-map.ru/api/v1' as const;
export const PRODUCTION_REALTIME_URL = 'wss://api.campus-map.ru/ws' as const;

/** Базовый URL по умолчанию для локального PoC (HTTP, без домена и TLS). */
export const API_BASE_URL = LOCAL_API_BASE_URL;
export const REALTIME_URL = LOCAL_REALTIME_URL;

export const HEALTH_PATH = '/health' as const;
export const READINESS_PATH = '/health/ready' as const;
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

export interface LocalEndpointOptions {
  protocol?: 'http' | 'https';
  host?: string;
  port?: number;
}

function buildAuthority(options: LocalEndpointOptions): { protocol: string; authority: string } {
  const protocol = options.protocol ?? 'http';
  const host = options.host ?? 'localhost';
  const port = options.port ?? DEFAULT_API_PORT;
  const defaultPort = (protocol === 'http' && port === 80) || (protocol === 'https' && port === 443);
  const authority = defaultPort ? host : `${host}:${port}`;
  return { protocol, authority };
}

/** Собирает базовый URL API для localhost, LAN IP или домена. */
export function buildApiBaseUrl(options: LocalEndpointOptions & { apiPrefix?: string } = {}): string {
  const { protocol, authority } = buildAuthority(options);
  const apiPrefix = options.apiPrefix ?? API_PREFIX;
  const normalizedPrefix = apiPrefix.startsWith('/') ? apiPrefix : `/${apiPrefix}`;
  return `${protocol}://${authority}${normalizedPrefix}`;
}

/** Собирает WebSocket-URL; http/https автоматически превращаются в ws/wss. */
export function buildRealtimeUrl(options: LocalEndpointOptions & { path?: string } = {}): string {
  const { protocol, authority } = buildAuthority(options);
  const wsProtocol = protocol === 'https' ? 'wss' : 'ws';
  const path = options.path ?? '/ws';
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${wsProtocol}://${authority}${normalizedPath}`;
}

/**
 * Правила именования и форматов, которые должны соблюдать обе стороны.
 * В production транспорт обязан быть HTTPS/TLS 1.2+ (NFR-05); для локального
 * PoC допустим HTTP, в том числе по IP в локальной сети.
 */
export const API_CONVENTIONS = {
  transport: 'production: HTTPS, TLS 1.2+; local PoC: HTTP/WS over localhost or LAN IP',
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
