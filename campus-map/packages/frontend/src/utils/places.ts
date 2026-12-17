import type { BuildingDto, PointDto } from '@campus-map/shared';
import { haversineMeters } from './geo';

/** Ближайший корпус к точке — используется как «место» метки (в DTO места нет). */
export function nearestPlaceName(location: PointDto, buildings: readonly BuildingDto[]): string {
  let best: BuildingDto | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const building of buildings) {
    const ring = building.outline.coordinates[0];
    if (!ring || ring.length === 0) continue;
    let lat = 0;
    let lon = 0;
    for (const [x, y] of ring) {
      lon += x ?? 0;
      lat += y ?? 0;
    }
    const center: PointDto = { lat: lat / ring.length, lon: lon / ring.length };
    const distance = haversineMeters(location, center);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = building;
    }
  }
  return best?.name ?? '';
}

export function buildingCenter(building: BuildingDto): PointDto {
  const ring = building.outline.coordinates[0] ?? [];
  if (ring.length === 0) return { lat: 55.9305, lon: 37.789 };
  let lat = 0;
  let lon = 0;
  for (const [x, y] of ring) {
    lon += x ?? 0;
    lat += y ?? 0;
  }
  return { lat: lat / ring.length, lon: lon / ring.length };
}

/** Расстояние в метрах по DTO (если сервер вернул distance_m). */
export function formatDistance(meters: number | null, metersTemplate: (n: number) => string): string {
  if (meters === null) return '';
  return metersTemplate(meters);
}
