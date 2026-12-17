import { Inject, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type {
  Bbox,
  MarkerType,
  SortOrder,
  Viewer,
} from '@campus-map/shared';
import { DatabaseService } from '../../../database/database.service';

export type MarkerRow = {
  id: string;
  author_id: string;
  type: MarkerType;
  text: string;
  lat: number;
  lon: number;
  status: 'published' | 'hidden' | 'deleted';
  event_starts_at: Date | string | null;
  question_deadline: Date | string | null;
  incident_is_dangerous: boolean | null;
  resolved_at: Date | string | null;
  expires_at: Date | string;
  created_at: Date | string;
  updated_at: Date | string;
  author_username: string;
  author_display_name: string;
  author_avatar_url: string | null;
  author_role: Viewer['role'];
  likes_count: number | string;
  comments_count: number | string;
  liked_by_me: boolean;
  distance_m: number | string | null;
};

export type MarkerPhotoRow = {
  id: string;
  marker_id: string;
  storage_key: string;
  sort_order: number;
};

export type MarkerListFilter = {
  viewer: Viewer;
  bbox?: Bbox;
  near?: { lat: number; lon: number; radius_m: number };
  types?: MarkerType[];
  from?: string;
  to?: string;
  author_id?: string;
  sort: SortOrder;
  include_hidden?: boolean;
  include_expired?: boolean;
  limit: number;
  cursor?:
    | { kind: 'recent'; created_at: string; id: string }
    | { kind: 'top'; likes_count: number; created_at: string; id: string }
    | { kind: 'distance'; distance_m: number; id: string };
};

export type MarkerCreateInput = {
  author_id: string;
  type: MarkerType;
  text: string;
  location: { lat: number; lon: number };
  event_starts_at: Date | null;
  question_deadline: Date | null;
  incident_is_dangerous: boolean | null;
  expires_at: Date;
  photos: { storage_key: string; sort_order: number }[];
};

export type MarkerUpdateInput = {
  text?: string;
  location?: { lat: number; lon: number };
  event_starts_at?: Date | null;
  question_deadline?: Date | null;
  incident_is_dangerous?: boolean | null;
  expires_at?: Date;
  photos?: { storage_key: string; sort_order: number }[];
};

const MARKER_SELECT = `
  SELECT m.id, m.author_id, m.type, m.text,
         ST_Y(m.location::geometry) AS lat, ST_X(m.location::geometry) AS lon,
         m.status, m.event_starts_at, m.question_deadline, m.incident_is_dangerous,
         m.resolved_at, m.expires_at, m.created_at, m.updated_at,
         u.username AS author_username, u.display_name AS author_display_name,
         u.avatar_url AS author_avatar_url, u.role AS author_role,
         (SELECT count(*)::int FROM marker_votes v WHERE v.marker_id = m.id) AS likes_count,
         (SELECT count(*)::int FROM comments c
          WHERE c.marker_id = m.id AND c.status = 'published') AS comments_count,
         EXISTS(SELECT 1 FROM marker_votes v
                WHERE v.marker_id = m.id AND v.user_id = $1) AS liked_by_me
`;

@Injectable()
export class MarkersRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async list(filter: MarkerListFilter): Promise<MarkerRow[]> {
    const params: unknown[] = [filter.viewer.id];
    const conditions: string[] = [];
    const isModerator =
      filter.viewer.role === 'moderator' || filter.viewer.role === 'admin';

    if (!filter.include_expired) {
      conditions.push('m.expires_at > now()');
    }

    if (isModerator) {
      conditions.push(
        filter.include_hidden
          ? `m.status IN ('published', 'hidden')`
          : `m.status = 'published'`,
      );
    } else {
      conditions.push(
        `(m.status = 'published' OR (m.status = 'hidden' AND m.author_id = $1))`,
      );
    }

    if (filter.bbox) {
      const [minLat, minLon, maxLat, maxLon] = filter.bbox;
      params.push(minLon, minLat, maxLon, maxLat);
      const n = params.length;
      conditions.push(
        `ST_Intersects(m.location::geometry,
          ST_MakeEnvelope($${n - 3}, $${n - 2}, $${n - 1}, $${n}, 4326))`,
      );
    }

    let distanceExpr = 'NULL::float8';
    if (filter.near) {
      params.push(filter.near.lon, filter.near.lat, filter.near.radius_m);
      const n = params.length;
      const point = `ST_SetSRID(ST_MakePoint($${n - 2}, $${n - 1}), 4326)::geography`;
      distanceExpr = `ST_Distance(m.location, ${point})`;
      conditions.push(`ST_DWithin(m.location, ${point}, $${n})`);
    }

    if (filter.types && filter.types.length > 0) {
      params.push(filter.types);
      conditions.push(`m.type = ANY($${params.length}::text[])`);
    }
    if (filter.from) {
      params.push(filter.from);
      conditions.push(`m.created_at >= $${params.length}::timestamptz`);
    }
    if (filter.to) {
      params.push(filter.to);
      conditions.push(`m.created_at <= $${params.length}::timestamptz`);
    }
    if (filter.author_id) {
      params.push(filter.author_id);
      conditions.push(`m.author_id = $${params.length}::uuid`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const inner = `
      SELECT m.id, m.author_id, m.type, m.text,
             ST_Y(m.location::geometry) AS lat, ST_X(m.location::geometry) AS lon,
             m.status, m.event_starts_at, m.question_deadline, m.incident_is_dangerous,
             m.resolved_at, m.expires_at, m.created_at, m.updated_at,
             u.username AS author_username, u.display_name AS author_display_name,
             u.avatar_url AS author_avatar_url, u.role AS author_role,
             (SELECT count(*)::int FROM marker_votes v WHERE v.marker_id = m.id) AS likes_count,
             (SELECT count(*)::int FROM comments c
              WHERE c.marker_id = m.id AND c.status = 'published') AS comments_count,
             EXISTS(SELECT 1 FROM marker_votes v
                    WHERE v.marker_id = m.id AND v.user_id = $1) AS liked_by_me,
             ${distanceExpr} AS distance_m
      FROM markers m
      JOIN users u ON u.id = m.author_id
      ${where}
    `;

    const outerConditions: string[] = [];
    if (filter.cursor) {
      if (filter.cursor.kind === 'recent') {
        params.push(filter.cursor.created_at, filter.cursor.id);
        const n = params.length;
        outerConditions.push(
          `(q.created_at, q.id) < ($${n - 1}::timestamptz, $${n}::uuid)`,
        );
      } else if (filter.cursor.kind === 'top') {
        params.push(filter.cursor.likes_count, filter.cursor.created_at, filter.cursor.id);
        const n = params.length;
        outerConditions.push(
          `(q.likes_count, q.created_at, q.id) <
           ($${n - 2}::int, $${n - 1}::timestamptz, $${n}::uuid)`,
        );
      } else {
        params.push(filter.cursor.distance_m, filter.cursor.id);
        const n = params.length;
        outerConditions.push(
          `(q.distance_m, q.id) > ($${n - 1}::float8, $${n}::uuid)`,
        );
      }
    }

    let orderBy: string;
    if (filter.sort === 'top') {
      orderBy = 'q.likes_count DESC, q.created_at DESC, q.id DESC';
    } else if (filter.sort === 'distance') {
      orderBy = 'q.distance_m ASC, q.id ASC';
    } else {
      orderBy = 'q.created_at DESC, q.id DESC';
    }

    params.push(filter.limit + 1);
    const outerWhere = outerConditions.length
      ? `WHERE ${outerConditions.join(' AND ')}`
      : '';

    const result = await this.db.query<MarkerRow>(
      `SELECT * FROM (${inner}) q
       ${outerWhere}
       ORDER BY ${orderBy}
       LIMIT $${params.length}`,
      params,
    );
    return result.rows;
  }

  async findById(id: string, viewerId: string): Promise<MarkerRow | null> {
    const result = await this.db.query<MarkerRow>(
      `${MARKER_SELECT}
       FROM markers m
       JOIN users u ON u.id = m.author_id
       WHERE m.id = $2::uuid`,
      [viewerId, id],
    );
    return result.rows[0] ?? null;
  }

  async photos(markerIds: string[]): Promise<MarkerPhotoRow[]> {
    if (markerIds.length === 0) return [];
    const result = await this.db.query<MarkerPhotoRow>(
      `SELECT id, marker_id, storage_key, sort_order
       FROM marker_photos
       WHERE marker_id = ANY($1::uuid[])
       ORDER BY marker_id, sort_order, id`,
      [markerIds],
    );
    return result.rows;
  }

  async createMarker(input: MarkerCreateInput): Promise<string> {
    return this.db.withTransaction(async (client) => {
      const result = await client.query<{ id: string }>(
        `INSERT INTO markers (
           author_id, type, text, location, status,
           event_starts_at, question_deadline, incident_is_dangerous, expires_at
         ) VALUES (
           $1::uuid, $2, $3,
           ST_SetSRID(ST_MakePoint($5, $4), 4326)::geography,
           'published', $6, $7, $8, $9
         )
         RETURNING id`,
        [
          input.author_id,
          input.type,
          input.text,
          input.location.lat,
          input.location.lon,
          input.event_starts_at,
          input.question_deadline,
          input.incident_is_dangerous,
          input.expires_at,
        ],
      );
      const markerId = result.rows[0]!.id;
      await this.insertPhotos(client, markerId, input.photos);
      return markerId;
    });
  }

  async updateMarker(id: string, input: MarkerUpdateInput): Promise<void> {
    await this.db.withTransaction(async (client) => {
      const sets: string[] = [];
      const params: unknown[] = [id];
      const add = (expression: string, value: unknown): void => {
        params.push(value);
        sets.push(`${expression.replace('?', `$${params.length}`)}`);
      };

      if (input.text !== undefined) add('text = ?', input.text);
      if (input.location !== undefined) {
        params.push(input.location.lon, input.location.lat);
        const n = params.length;
        sets.push(
          `location = ST_SetSRID(ST_MakePoint($${n - 1}, $${n}), 4326)::geography`,
        );
      }
      if (input.event_starts_at !== undefined) {
        add('event_starts_at = ?', input.event_starts_at);
      }
      if (input.question_deadline !== undefined) {
        add('question_deadline = ?', input.question_deadline);
      }
      if (input.incident_is_dangerous !== undefined) {
        add('incident_is_dangerous = ?', input.incident_is_dangerous);
      }
      if (input.expires_at !== undefined) add('expires_at = ?', input.expires_at);

      if (sets.length > 0) {
        await client.query(
          `UPDATE markers SET ${sets.join(', ')} WHERE id = $1::uuid`,
          params,
        );
      }
      if (input.photos !== undefined) {
        await client.query('DELETE FROM marker_photos WHERE marker_id = $1::uuid', [id]);
        await this.insertPhotos(client, id, input.photos);
      }
    });
  }

  async setStatus(id: string, status: 'published' | 'hidden' | 'deleted'): Promise<void> {
    await this.db.query('UPDATE markers SET status = $2 WHERE id = $1::uuid', [id, status]);
  }

  async setResolved(id: string, resolvedAt: Date): Promise<void> {
    await this.db.query(
      'UPDATE markers SET resolved_at = $2 WHERE id = $1::uuid',
      [id, resolvedAt],
    );
  }

  async addLike(markerId: string, userId: string): Promise<number> {
    await this.db.query(
      `INSERT INTO marker_votes (marker_id, user_id)
       VALUES ($1::uuid, $2::uuid)
       ON CONFLICT (marker_id, user_id) DO NOTHING`,
      [markerId, userId],
    );
    return this.likesCount(markerId);
  }

  async removeLike(markerId: string, userId: string): Promise<number> {
    await this.db.query(
      'DELETE FROM marker_votes WHERE marker_id = $1::uuid AND user_id = $2::uuid',
      [markerId, userId],
    );
    return this.likesCount(markerId);
  }

  private async likesCount(markerId: string): Promise<number> {
    const result = await this.db.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM marker_votes WHERE marker_id = $1::uuid',
      [markerId],
    );
    return result.rows[0]?.count ?? 0;
  }

  async findIdempotency(
    userId: string,
    endpoint: string,
    key: string,
  ): Promise<{ request_hash: string; response_body: unknown } | null> {
    const result = await this.db.query<{ request_hash: string; response_body: unknown }>(
      `SELECT request_hash, response_body
       FROM idempotency_keys
       WHERE user_id = $1::uuid AND endpoint = $2 AND key = $3
         AND expires_at > now()`,
      [userId, endpoint, key],
    );
    return result.rows[0] ?? null;
  }

  async saveIdempotency(input: {
    userId: string;
    endpoint: string;
    key: string;
    requestHash: string;
    responseBody: unknown;
    expiresAt: Date;
  }): Promise<void> {
    await this.db.query(
      `INSERT INTO idempotency_keys (
         user_id, endpoint, key, request_hash, response_body, expires_at
       ) VALUES ($1::uuid, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id, endpoint, key) DO UPDATE
       SET request_hash = EXCLUDED.request_hash,
           response_body = EXCLUDED.response_body,
           created_at = now(),
           expires_at = EXCLUDED.expires_at
       WHERE idempotency_keys.expires_at <= now()`,
      [
        input.userId,
        input.endpoint,
        input.key,
        input.requestHash,
        JSON.stringify(input.responseBody),
        input.expiresAt,
      ],
    );
  }

  private async insertPhotos(
    client: PoolClient,
    markerId: string,
    photos: { storage_key: string; sort_order: number }[],
  ): Promise<void> {
    for (const photo of photos) {
      await client.query(
        `INSERT INTO marker_photos (marker_id, storage_key, sort_order)
         VALUES ($1::uuid, $2, $3)`,
        [markerId, photo.storage_key, photo.sort_order],
      );
    }
  }
}
