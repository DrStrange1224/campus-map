import { z } from 'zod';
import {
  MARKER_LIMITS,
  MARKER_RADII_M,
  MARKER_TYPES,
  PAGINATION,
  SORT_ORDERS,
  type ListMarkersQuery,
  type MarkerRadiusM,
} from '@campus-map/shared';
import { AppException } from '../../../common/http/app-exception';
import { parseBbox } from '../../geodata/geo.service';

export const pointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

const timestampSchema = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Некорректная дата');

export const photoRefSchema = z.object({
  storage_key: z.string().min(1).max(500),
  sort_order: z.number().int().min(0).max(100),
});

export const createMarkerSchema = z.object({
  type: z.enum(MARKER_TYPES),
  text: z.string().min(MARKER_LIMITS.textMinLength).max(MARKER_LIMITS.textMaxLength),
  location: pointSchema,
  event_starts_at: timestampSchema.optional(),
  question_deadline: timestampSchema.optional(),
  incident_is_dangerous: z.boolean().optional(),
  photos: z.array(photoRefSchema).max(MARKER_LIMITS.maxPhotos).optional(),
});

export const updateMarkerSchema = z.object({
  text: z
    .string()
    .min(MARKER_LIMITS.textMinLength)
    .max(MARKER_LIMITS.textMaxLength)
    .optional(),
  location: pointSchema.optional(),
  event_starts_at: timestampSchema.optional(),
  question_deadline: timestampSchema.optional(),
  incident_is_dangerous: z.boolean().optional(),
  photos: z.array(photoRefSchema).max(MARKER_LIMITS.maxPhotos).optional(),
  type: z.string().optional(),
});

const booleanQuery = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => value === true || value === 'true' || value === '1');

export const listMarkersQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(PAGINATION.minLimit)
    .max(PAGINATION.maxLimit)
    .default(PAGINATION.defaultLimit),
  cursor: z.string().min(1).max(1024).optional(),
  bbox: z.string().optional(),
  near: z.string().optional(),
  radius: z.coerce.number().int().optional(),
  type: z.string().optional(),
  from: timestampSchema.optional(),
  to: timestampSchema.optional(),
  author_id: z.string().uuid().optional(),
  sort: z.enum(SORT_ORDERS).optional(),
  include_hidden: booleanQuery.optional(),
  include_expired: booleanQuery.optional(),
});

export type ListMarkersRawQuery = z.infer<typeof listMarkersQuerySchema>;

function invalid(field: string, message: string): AppException {
  return AppException.validation([{ field, code: 'INVALID_FORMAT', message }]);
}

export function toListMarkersQuery(raw: ListMarkersRawQuery): ListMarkersQuery {
  const result: ListMarkersQuery = {
    limit: raw.limit,
    cursor: raw.cursor,
    author_id: raw.author_id,
    sort: raw.sort,
    include_hidden: raw.include_hidden,
    include_expired: raw.include_expired,
    from: raw.from,
    to: raw.to,
  };

  if (raw.bbox) result.bbox = parseBbox(raw.bbox);

  if (raw.near) {
    const parts = raw.near.split(',').map(Number);
    if (
      parts.length !== 2 ||
      parts.some((part) => !Number.isFinite(part)) ||
      parts[0]! < -90 ||
      parts[0]! > 90 ||
      parts[1]! < -180 ||
      parts[1]! > 180
    ) {
      throw invalid('near', 'Ожидается lat,lon в WGS84');
    }
    const radius = raw.radius ?? 300;
    if (!(MARKER_RADII_M as readonly number[]).includes(radius)) {
      throw invalid('radius', 'Допустимо 100, 300 или 1000');
    }
    result.near = {
      lat: parts[0]!,
      lon: parts[1]!,
      radius_m: radius as MarkerRadiusM,
    };
  } else if (raw.radius !== undefined) {
    throw invalid('radius', 'radius используется только вместе с near');
  }

  if (raw.type) {
    const types = raw.type
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    for (const type of types) {
      if (!(MARKER_TYPES as readonly string[]).includes(type)) {
        throw invalid('type', `Неизвестный тип метки: ${type}`);
      }
    }
    result.types = types as ListMarkersQuery['types'];
  }

  if (raw.sort === 'distance' && !result.near) {
    throw invalid('sort', 'sort=distance требует near');
  }

  return result;
}
