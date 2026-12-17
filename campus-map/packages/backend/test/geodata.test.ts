import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { withGeoCache } from '../src/common/http/etag';
import type { GeoLookupService } from '../src/modules/geodata/geo-lookup.service';
import type { GeoRepository, PoiRow } from '../src/modules/geodata/geo.repository';
import { GeoService, parseBbox } from '../src/modules/geodata/geo.service';

describe('withGeoCache', () => {
  function createReq(ifNoneMatch?: string): Request {
    return {
      headers: ifNoneMatch ? { 'if-none-match': ifNoneMatch } : {},
    } as unknown as Request;
  }

  function createRes() {
    const headers: Record<string, string> = {};
    const status = vi.fn();
    return {
      headers,
      status,
      res: {
        setHeader: (name: string, value: string) => {
          headers[name.toLowerCase()] = value;
        },
        status,
      } as unknown as Response,
    };
  }

  it('проставляет ETag и Cache-Control', () => {
    const { res, headers, status } = createRes();
    const body = [{ id: 'b1' }];
    expect(withGeoCache(createReq(), res, body)).toBe(body);
    expect(headers.etag).toMatch(/^".+"$/);
    expect(headers['cache-control']).toBe('public, max-age=3600');
    expect(status).not.toHaveBeenCalled();
  });

  it('возвращает undefined и 304 при совпадении If-None-Match', () => {
    const body = [{ id: 'b1' }];
    const first = createRes();
    withGeoCache(createReq(), first.res, body);
    const etag = first.headers.etag;

    const second = createRes();
    expect(withGeoCache(createReq(etag), second.res, body)).toBeUndefined();
    expect(second.status).toHaveBeenCalledWith(304);
  });
});

describe('GeoService', () => {
  function createService() {
    const repo = {
      buildings: vi.fn(),
      buildingById: vi.fn(),
      floors: vi.fn(),
      rooms: vi.fn(),
      pois: vi.fn(),
      search: vi.fn(),
    };
    const lookup = {
      floorExists: vi.fn().mockResolvedValue(true),
      findBuildingAtPoint: vi.fn(),
    };
    const service = new GeoService(
      repo as unknown as GeoRepository,
      lookup as unknown as GeoLookupService,
    );
    return { repo, lookup, service };
  }

  it('возвращает 404 для отсутствующего корпуса и этажа', async () => {
    const { repo, lookup, service } = createService();
    repo.buildingById.mockResolvedValue(null);
    await expect(service.building('missing')).rejects.toMatchObject({
      code: 'MARKER_NOT_FOUND',
      status: 404,
    });

    lookup.floorExists.mockResolvedValue(false);
    await expect(service.rooms('missing-floor')).rejects.toMatchObject({
      code: 'MARKER_NOT_FOUND',
      status: 404,
    });
  });

  it('пагинирует POI курсором', async () => {
    const { repo, service } = createService();
    const makePoi = (id: string): PoiRow => ({
      id,
      building_id: null,
      floor_id: null,
      name: `POI ${id}`,
      category: 'entrance',
      lat: 55.93,
      lon: 37.79,
    });
    repo.pois
      .mockResolvedValueOnce([makePoi('2'), makePoi('3')])
      .mockResolvedValueOnce([makePoi('3')]);

    const first = await service.pois({ limit: 1 });
    expect(first.items).toHaveLength(1);
    expect(first.next_cursor).toBeTruthy();

    const second = await service.pois({ limit: 1, cursor: first.next_cursor! });
    expect(second.items.map((item) => item.id)).toEqual(['3']);
    expect(second.next_cursor).toBeNull();
    expect(repo.pois.mock.calls[1]?.[0].cursor).toEqual({ name: 'POI 2', id: '2' });
  });

  it('отклоняет некорректный курсор и короткий поисковый запрос', async () => {
    const { service } = createService();
    await expect(service.pois({ limit: 10, cursor: '!!!' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 422,
    });
    await expect(service.search('ab', 10)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 422,
    });
  });

  it('разбирает bbox и отклоняет неверный формат', () => {
    expect(parseBbox('55.9,37.7,56.0,37.8')).toEqual([55.9, 37.7, 56.0, 37.8]);
    expect(() => parseBbox('55.9,37.7')).toThrow();
  });
});
