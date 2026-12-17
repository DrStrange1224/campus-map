import type { PointDto, Uuid } from '../base';

export interface BuildingDto {
  id: Uuid;
  name: string;
  address: string;
  /** GeoJSON Polygon в WGS84. */
  outline: { type: 'Polygon'; coordinates: number[][][] };
  floors_count: number;
}

export interface FloorDto {
  id: Uuid;
  building_id: Uuid;
  level: number;
  /** null → «план недоступен» (FR-20). */
  plan_url: string | null;
}

export interface RoomDto {
  id: Uuid;
  floor_id: Uuid;
  number: string;
  name: string;
  location: PointDto;
}

export interface PoiDto {
  id: Uuid;
  building_id: Uuid | null;
  floor_id: Uuid | null;
  name: string;
  /** Открытый справочник: canteen, library, entrance, atm, ... */
  category: string;
  location: PointDto;
}

export interface SearchResultDto {
  kind: 'building' | 'room' | 'poi';
  id: Uuid;
  title: string;
  subtitle: string | null;
  location: PointDto;
  building_id: Uuid | null;
}
