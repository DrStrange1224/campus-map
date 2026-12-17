import type { PointDto } from '@campus-map/shared';

const EARTH_RADIUS_M = 6_371_000;

function toRad(value: number): number {
  return (value * Math.PI) / 180;
}

/** Расстояние между двумя точками WGS84 в метрах (формула гаверсинуса). */
export function haversineMeters(a: PointDto, b: PointDto): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;
  return Math.round(2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h))));
}

export function parsePoint(value: string | null | undefined): PointDto | null {
  if (!value) return null;
  const [latRaw, lonRaw] = value.split(',');
  const lat = Number(latRaw);
  const lon = Number(lonRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

export function parseBbox(value: string | undefined): [number, number, number, number] | null {
  if (!value) return null;
  const parts = value.split(',').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [minLat, minLon, maxLat, maxLon] = parts as [number, number, number, number];
  if (minLat > maxLat || minLon > maxLon) return null;
  return [minLat, minLon, maxLat, maxLon];
}

export function formatPoint(point: PointDto): string {
  return `${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}`;
}
