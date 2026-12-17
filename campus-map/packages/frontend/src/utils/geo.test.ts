import { describe, expect, it } from 'vitest';
import { formatPoint, haversineMeters, parseBbox, parsePoint } from './geo';

describe('geo utils', () => {
  it('haversineMeters возвращает 0 для одной и той же точки', () => {
    expect(haversineMeters({ lat: 55.93, lon: 37.79 }, { lat: 55.93, lon: 37.79 })).toBe(0);
  });

  it('haversineMeters считает расстояние по WGS84 симметрично', () => {
    const a = { lat: 55.9305, lon: 37.789 };
    const b = { lat: 55.9315, lon: 37.789 };
    const ab = haversineMeters(a, b);
    const ba = haversineMeters(b, a);
    expect(ab).toBe(ba);
    // 0.001° широты ≈ 111 м
    expect(ab).toBeGreaterThan(105);
    expect(ab).toBeLessThan(118);
  });

  it('parsePoint разбирает "lat,lon" и отсекает некорректные значения', () => {
    expect(parsePoint('55.93, 37.79')).toEqual({ lat: 55.93, lon: 37.79 });
    expect(parsePoint('-90,-180')).toEqual({ lat: -90, lon: -180 });
    expect(parsePoint('91,37')).toBeNull();
    expect(parsePoint('55,-181')).toBeNull();
    expect(parsePoint('abc,def')).toBeNull();
    expect(parsePoint('55')).toBeNull();
    expect(parsePoint('')).toBeNull();
    expect(parsePoint(null)).toBeNull();
    expect(parsePoint(undefined)).toBeNull();
  });

  it('parseBbox принимает 4 числа и проверяет порядок границ', () => {
    expect(parseBbox('55,37,56,38')).toEqual([55, 37, 56, 38]);
    expect(parseBbox('56,37,55,38')).toBeNull();
    expect(parseBbox('55,38,56,37')).toBeNull();
    expect(parseBbox('55,37,56')).toBeNull();
    expect(parseBbox('55,37,56,x')).toBeNull();
    expect(parseBbox(undefined)).toBeNull();
  });

  it('formatPoint форматирует координаты с 5 знаками', () => {
    expect(formatPoint({ lat: 55.9305, lon: 37.789 })).toBe('55.93050, 37.78900');
  });
});
