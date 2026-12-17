import type { Uuid } from '../base';

/** Глобальная комната карты: новые метки всего кампуса (FR-12). */
export const GLOBAL_ROOM = 'map:global' as const;
export type GlobalRoom = typeof GLOBAL_ROOM;

/** Комната корпуса: map:{building_id}. */
export type BuildingRoom = `map:${string}`;

/** Комната метки: marker:{marker_id} (комментарии, лайки, статус «решено»). */
export type MarkerRoom = `marker:${string}`;

/** Личная комната пользователя: user:{user_id}; сервер подписывает автоматически. */
export type UserRoom = `user:${string}`;

export type RealtimeRoom = GlobalRoom | BuildingRoom | MarkerRoom | UserRoom;

export const ROOM_PREFIXES = {
  map: 'map:',
  marker: 'marker:',
  user: 'user:',
} as const;

export function mapRoom(buildingId: Uuid): BuildingRoom {
  return `map:${buildingId}`;
}

export function markerRoom(markerId: Uuid): MarkerRoom {
  return `marker:${markerId}`;
}

export function userRoom(userId: Uuid): UserRoom {
  return `user:${userId}`;
}

/** Хелперы для сборки имён комнат без ручной конкатенации. */
export const ROOMS = {
  global: GLOBAL_ROOM,
  map: mapRoom,
  marker: markerRoom,
  user: userRoom,
} as const;
