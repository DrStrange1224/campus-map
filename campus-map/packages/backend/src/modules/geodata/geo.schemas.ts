import { z } from 'zod';
import { PAGINATION, SEARCH_POLICY } from '@campus-map/shared';

export const idParamSchema = z.string().uuid();

const bboxStringSchema = z
  .string()
  .transform((value, ctx) => {
    const parts = value.split(',').map((part) => Number(part.trim()));
    if (
      parts.length !== 4 ||
      parts.some((part) => !Number.isFinite(part)) ||
      parts[0]! < -90 ||
      parts[0]! > 90 ||
      parts[2]! < -90 ||
      parts[2]! > 90 ||
      parts[1]! < -180 ||
      parts[1]! > 180 ||
      parts[3]! < -180 ||
      parts[3]! > 180 ||
      parts[0]! >= parts[2]! ||
      parts[1]! >= parts[3]!
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'bbox должен быть minLat,minLon,maxLat,maxLon в WGS84',
      });
      return z.NEVER;
    }
    return value;
  });

export const poisQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(PAGINATION.minLimit)
    .max(PAGINATION.maxLimit)
    .default(PAGINATION.defaultLimit),
  cursor: z.string().min(1).max(512).optional(),
  bbox: bboxStringSchema.optional(),
  building_id: z.string().uuid().optional(),
  floor_id: z.string().uuid().optional(),
  category: z.string().min(1).max(64).optional(),
});

export const searchQuerySchema = z.object({
  q: z.string().min(SEARCH_POLICY.minQueryLength).max(200),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(SEARCH_POLICY.maxResults)
    .default(SEARCH_POLICY.maxResults),
});

export type PoisQuery = z.infer<typeof poisQuerySchema>;
export type SearchQuery = z.infer<typeof searchQuerySchema>;
