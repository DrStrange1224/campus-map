/**
 * Базовые типы общих соглашений Campus Map.
 * Источник: lab2.md, раздел «Контракты API и форматы данных».
 */

/** UUID v4 в строковом виде. */
export type Uuid = string;

/** Момент времени в формате RFC 3339 (UTC, суффикс Z), например 2026-11-20T09:00:00Z. */
export type Timestamp = string;

/** Координаты WGS84. */
export interface PointDto {
  /** Широта. */
  lat: number;
  /** Долгота. */
  lon: number;
}

/** Курсорная страница ответа API. */
export interface Page<T> {
  items: T[];
  /** Непрозрачный курсор следующей страницы или null. */
  next_cursor: string | null;
}

/**
 * Bbox в порядке minLat,minLon,maxLat,maxLon.
 * Используется в сервисном слое; в HTTP-строке передаётся как "minLat,minLon,maxLat,maxLon".
 */
export type Bbox = [minLat: number, minLon: number, maxLat: number, maxLon: number];
