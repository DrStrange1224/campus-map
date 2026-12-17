import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { CACHE_CONTROL, HEADERS } from '@campus-map/shared';

/**
 * Проставляет ETag/Cache-Control для геоданных (FR-05) и обрабатывает
 * If-None-Match. Возвращает undefined при 304.
 */
export function withGeoCache(req: Request, res: Response, body: unknown): unknown {
  const serialized = JSON.stringify(body);
  const etag = `"${createHash('sha1').update(serialized).digest('base64url')}"`;
  res.setHeader(HEADERS.etag, etag);
  res.setHeader(HEADERS.cacheControl, CACHE_CONTROL.geo);

  const ifNoneMatch = req.headers['if-none-match'];
  if (typeof ifNoneMatch === 'string') {
    const matches = ifNoneMatch
      .split(',')
      .map((value) => value.trim())
      .some((value) => value === etag || value === '*');
    if (matches) {
      res.status(304);
      return undefined;
    }
  }
  return body;
}
