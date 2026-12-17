import { Inject, Injectable } from '@nestjs/common';
import type {
  Bbox,
  BuildingDto,
  FloorDto,
  GeoService as GeoServiceContract,
  Page,
  PoiDto,
  RoomDto,
  SearchResultDto,
} from '@campus-map/shared';
import { AppException } from '../../common/http/app-exception';
import { GeoLookupService } from './geo-lookup.service';
import { GeoRepository } from './geo.repository';

export function parseBbox(value: string): Bbox {
  const [minLat, minLon, maxLat, maxLon] = value.split(',').map(Number);
  if (
    minLat === undefined ||
    minLon === undefined ||
    maxLat === undefined ||
    maxLon === undefined ||
    [minLat, minLon, maxLat, maxLon].some((part) => !Number.isFinite(part))
  ) {
    throw AppException.validation([
      { field: 'bbox', code: 'INVALID_FORMAT', message: 'Ожидается minLat,minLon,maxLat,maxLon' },
    ]);
  }
  return [minLat, minLon, maxLat, maxLon];
}

function encodePoiCursor(value: { name: string; id: string }): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function decodePoiCursor(cursor: string | undefined): { name: string; id: string } | undefined {
  if (!cursor) return undefined;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      name?: unknown;
      id?: unknown;
    };
    if (typeof parsed.name !== 'string' || typeof parsed.id !== 'string') {
      throw new Error('bad cursor');
    }
    return { name: parsed.name, id: parsed.id };
  } catch {
    throw AppException.validation([
      { field: 'cursor', code: 'INVALID_CURSOR', message: 'Некорректный курсор' },
    ]);
  }
}

@Injectable()
export class GeoService implements GeoServiceContract {
  constructor(
    @Inject(GeoRepository) private readonly repo: GeoRepository,
    @Inject(GeoLookupService) private readonly lookup: GeoLookupService,
  ) {}

  buildings(): Promise<BuildingDto[]> {
    return this.repo.buildings();
  }

  async building(id: string): Promise<BuildingDto> {
    const building = await this.repo.buildingById(id);
    if (!building) {
      throw new AppException('MARKER_NOT_FOUND', { detail: 'Корпус не найден' });
    }
    return building;
  }

  async floors(buildingId: string): Promise<FloorDto[]> {
    await this.building(buildingId);
    return this.repo.floors(buildingId);
  }

  async rooms(floorId: string): Promise<RoomDto[]> {
    if (!(await this.lookup.floorExists(floorId))) {
      throw new AppException('MARKER_NOT_FOUND', { detail: 'Этаж не найден' });
    }
    return this.repo.rooms(floorId);
  }

  async pois(
    query: {
      bbox?: string;
      building_id?: string;
      floor_id?: string;
      category?: string;
    } & { limit?: number; cursor?: string },
  ): Promise<Page<PoiDto>> {
    const limit = query.limit ?? 20;
    const cursor = decodePoiCursor(query.cursor);
    const bbox = query.bbox ? parseBbox(query.bbox) : undefined;

    const rows = await this.repo.pois({
      bbox,
      building_id: query.building_id,
      floor_id: query.floor_id,
      category: query.category,
      limit,
      cursor,
    });
    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const last = items[items.length - 1];
    return {
      items,
      next_cursor:
        hasMore && last ? encodePoiCursor({ name: last.name, id: last.id }) : null,
    };
  }

  async search(q: string, limit: number): Promise<SearchResultDto[]> {
    const query = q.trim();
    if (query.length < 3) {
      throw AppException.validation([
        { field: 'q', code: 'TOO_SHORT', message: 'Минимум 3 символа' },
      ]);
    }
    return this.repo.search(query, limit);
  }
}
