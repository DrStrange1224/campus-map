import { Inject, Injectable } from '@nestjs/common';
import type {
  Bbox,
  BuildingDto,
  FloorDto,
  PoiDto,
  RoomDto,
  SearchResultDto,
} from '@campus-map/shared';
import { DatabaseService } from '../../database/database.service';

type PointRow = { lat: number; lon: number };

export type PoiRow = PointRow & {
  id: string;
  building_id: string | null;
  floor_id: string | null;
  name: string;
  category: string;
};

export type BuildingRow = {
  id: string;
  name: string;
  address: string;
  outline: BuildingDto['outline'];
  floors_count: number;
};

export type FloorRow = {
  id: string;
  building_id: string;
  level: number;
  plan_url: string | null;
};

export type RoomRow = PointRow & {
  id: string;
  floor_id: string;
  number: string;
  name: string;
};

export type SearchRow = PointRow & {
  kind: 'building' | 'room' | 'poi';
  id: string;
  title: string;
  subtitle: string | null;
  building_id: string | null;
};

export type PoiListFilter = {
  bbox?: Bbox;
  building_id?: string;
  floor_id?: string;
  category?: string;
  limit: number;
  cursor?: { name: string; id: string };
};

function toPoint(row: PointRow): { lat: number; lon: number } {
  return { lat: Number(row.lat), lon: Number(row.lon) };
}

@Injectable()
export class GeoRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async buildings(): Promise<BuildingDto[]> {
    const result = await this.db.query<BuildingRow>(
      `SELECT b.id, b.name, b.address,
              ST_AsGeoJSON(b.outline)::jsonb AS outline,
              (SELECT count(*)::int FROM floors f WHERE f.building_id = b.id) AS floors_count
       FROM buildings b
       ORDER BY b.name`,
    );
    return result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      address: row.address,
      outline: row.outline,
      floors_count: row.floors_count,
    }));
  }

  async buildingById(id: string): Promise<BuildingDto | null> {
    const result = await this.db.query<BuildingRow>(
      `SELECT b.id, b.name, b.address,
              ST_AsGeoJSON(b.outline)::jsonb AS outline,
              (SELECT count(*)::int FROM floors f WHERE f.building_id = b.id) AS floors_count
       FROM buildings b
       WHERE b.id = $1`,
      [id],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      address: row.address,
      outline: row.outline,
      floors_count: row.floors_count,
    };
  }

  async floors(buildingId: string): Promise<FloorDto[]> {
    const result = await this.db.query<FloorRow>(
      `SELECT id, building_id, level, plan_url
       FROM floors WHERE building_id = $1 ORDER BY level`,
      [buildingId],
    );
    return result.rows.map((row) => ({
      id: row.id,
      building_id: row.building_id,
      level: row.level,
      plan_url: row.plan_url,
    }));
  }

  async rooms(floorId: string): Promise<RoomDto[]> {
    const result = await this.db.query<RoomRow>(
      `SELECT id, floor_id, number, name,
              ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lon
       FROM rooms WHERE floor_id = $1 ORDER BY number`,
      [floorId],
    );
    return result.rows.map((row) => ({
      id: row.id,
      floor_id: row.floor_id,
      number: row.number,
      name: row.name,
      location: toPoint(row),
    }));
  }

  async pois(filter: PoiListFilter): Promise<PoiDto[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter.bbox) {
      const [minLat, minLon, maxLat, maxLon] = filter.bbox;
      params.push(minLon, minLat, maxLon, maxLat);
      const n = params.length;
      conditions.push(
        `ST_Intersects(p.location::geometry,
          ST_MakeEnvelope($${n - 3}, $${n - 2}, $${n - 1}, $${n}, 4326))`,
      );
    }
    if (filter.building_id) {
      params.push(filter.building_id);
      conditions.push(`p.building_id = $${params.length}`);
    }
    if (filter.floor_id) {
      params.push(filter.floor_id);
      conditions.push(`p.floor_id = $${params.length}`);
    }
    if (filter.category) {
      params.push(filter.category);
      conditions.push(`p.category = $${params.length}`);
    }
    if (filter.cursor) {
      params.push(filter.cursor.name, filter.cursor.id);
      const n = params.length;
      conditions.push(`(p.name, p.id::text) > ($${n - 1}, $${n})`);
    }
    params.push(filter.limit + 1);

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await this.db.query<PoiRow>(
      `SELECT p.id, p.building_id, p.floor_id, p.name, p.category,
              ST_Y(p.location::geometry) AS lat, ST_X(p.location::geometry) AS lon
       FROM pois p
       ${where}
       ORDER BY p.name, p.id
       LIMIT $${params.length}`,
      params,
    );
    return result.rows.map((row) => ({
      id: row.id,
      building_id: row.building_id,
      floor_id: row.floor_id,
      name: row.name,
      category: row.category,
      location: toPoint(row),
    }));
  }

  async search(query: string, limit: number): Promise<SearchResultDto[]> {
    const result = await this.db.query<SearchRow>(
      `WITH results AS (
         SELECT 'building'::text AS kind, b.id, b.name AS title, b.address AS subtitle,
                ST_Y(ST_Centroid(b.outline)) AS lat, ST_X(ST_Centroid(b.outline)) AS lon,
                b.id AS building_id,
                CASE WHEN lower(b.name) LIKE lower($1) || '%' THEN 0 ELSE 1 END AS rank,
                similarity(b.name, $1) AS sim
         FROM buildings b
         WHERE b.name ILIKE '%' || $1 || '%' OR b.address ILIKE '%' || $1 || '%'
         UNION ALL
         SELECT 'room', r.id, r.number,
                b.name || ', этаж ' || f.level,
                ST_Y(r.location::geometry), ST_X(r.location::geometry), b.id,
                CASE WHEN lower(r.number) LIKE lower($1) || '%' THEN 0 ELSE 1 END,
                similarity(r.number, $1)
         FROM rooms r
         JOIN floors f ON f.id = r.floor_id
         JOIN buildings b ON b.id = f.building_id
         WHERE r.number ILIKE '%' || $1 || '%' OR r.name ILIKE '%' || $1 || '%'
         UNION ALL
         SELECT 'poi', p.id, p.name,
                coalesce(b.name, p.category),
                ST_Y(p.location::geometry), ST_X(p.location::geometry), p.building_id,
                CASE WHEN lower(p.name) LIKE lower($1) || '%' THEN 0 ELSE 1 END,
                similarity(p.name, $1)
         FROM pois p
         LEFT JOIN buildings b ON b.id = p.building_id
         WHERE p.name ILIKE '%' || $1 || '%'
       )
       SELECT kind, id, title, subtitle, lat, lon, building_id
       FROM results
       ORDER BY rank, sim DESC, title
       LIMIT $2`,
      [query, limit],
    );
    return result.rows.map((row) => ({
      kind: row.kind,
      id: row.id,
      title: row.title,
      subtitle: row.subtitle,
      location: toPoint(row),
      building_id: row.building_id,
    }));
  }
}
