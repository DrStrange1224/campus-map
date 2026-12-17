import { describe, expect, it } from 'vitest';
import { allTypes, activeFiltersCount, buildMarkerQuery, DEFAULT_FILTERS, type MapFilters } from './types';

function withFilters(
  patch: Partial<Omit<MapFilters, 'types'>> & { types?: Partial<MapFilters['types']> },
): MapFilters {
  return {
    ...DEFAULT_FILTERS,
    ...patch,
    types: { ...DEFAULT_FILTERS.types, ...(patch.types ?? {}) },
  };
}

describe('buildMarkerQuery', () => {
  const now = Date.parse('2026-12-17T12:00:00.000Z');

  it('по умолчанию передаёт near, radius, sort и limit, но не type/time', () => {
    const query = buildMarkerQuery(DEFAULT_FILTERS, { now });
    expect(query).not.toBeNull();
    expect(query).toMatchObject({
      near: '55.9305,37.789',
      radius: 300,
      sort: 'recent',
      limit: 100,
    });
    expect(query).not.toHaveProperty('type');
    expect(query).not.toHaveProperty('from');
    expect(query).not.toHaveProperty('include_expired');
  });

  it('возвращает null, если не выбрано ни одного типа', () => {
    const filters = withFilters({
      types: { event: false, question: false, incident: false, announcement: false },
    });
    expect(buildMarkerQuery(filters, { now })).toBeNull();
  });

  it('кодирует выбранные типы, период, радиус, сортировку и include_expired', () => {
    const filters = withFilters({
      types: { event: false, question: true, incident: false, announcement: true },
      time: '6h',
      radius: 1000,
      sort: 'distance',
      includeExpired: true,
    });
    const query = buildMarkerQuery(filters, { now, origin: { lat: 55.93, lon: 37.79 } });
    expect(query).toEqual({
      near: '55.93,37.79',
      radius: 1000,
      sort: 'distance',
      limit: 100,
      type: 'question,announcement',
      from: new Date(now - 6 * 3_600_000).toISOString(),
      include_expired: true,
    });
  });

  it('для всех выбранных типов не передаёт type', () => {
    const query = buildMarkerQuery(withFilters({ sort: 'top', time: '1h' }), { now });
    expect(query).not.toHaveProperty('type');
    expect(query?.sort).toBe('top');
    expect(query?.from).toBe(new Date(now - 3_600_000).toISOString());
  });
});

describe('activeFiltersCount / allTypes', () => {
  it('для фильтров по умолчанию счётчик равен 0', () => {
    expect(activeFiltersCount(DEFAULT_FILTERS)).toBe(0);
    expect(allTypes(DEFAULT_FILTERS)).toBe(true);
  });

  it('считает каждый изменённый параметр', () => {
    const filters = withFilters({
      types: { event: false },
      time: '1d',
      radius: 100,
      sort: 'distance',
      includeExpired: true,
    });
    expect(allTypes(filters)).toBe(false);
    expect(activeFiltersCount(filters)).toBe(5);
  });
});
