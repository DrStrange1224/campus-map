import type { Uuid } from '../base';
import type { AuthResult, ChangePasswordRequest, LoginRequest, LogoutRequest, RefreshTokenRequest, RegisterRequest } from '../dto/auth';
import type { BuildingDto, FloorDto, PoiDto, RoomDto, SearchResultDto } from '../dto/geo';
import type { CreateMarkerCommand, MarkerDto, MarkerLikeDto, UpdateMarkerCommand } from '../dto/markers';
import type { CommentDto, CreateCommentRequest } from '../dto/comments';
import type { ApplyModerationActionRequest, ModerationActionDto, ReportDto, CreateReportRequest } from '../dto/moderation';
import type { NotificationDto } from '../dto/notifications';
import type { ChangeRoleRequest, MeDto, PublicProfileDto, UpdateProfileInput, UserBriefDto } from '../dto/users';
import type { PresignUploadRequest, PresignedUploadDto } from '../dto/uploads';
import type { RealtimeTicketDto } from '../dto/realtime';
import type { Page } from '../base';
import type {
  ListMarkersParams,
  ModerationQueueQuery,
  NotificationListQuery,
  PaginationParams,
  PoiListQuery,
  SearchQuery,
} from './queries';

/**
 * Относительные пути API (без префикса /api/v1).
 * Значения совпадают с таблицами lab2.md; для path-параметров предусмотрены builders.
 */
export const ROUTES = {
  auth: {
    register: '/auth/register',
    login: '/auth/login',
    refresh: '/auth/refresh',
    logout: '/auth/logout',
  },
  users: {
    me: '/users/me',
    changePassword: '/users/me/password',
    byId: (id: Uuid) => `/users/${id}`,
    role: (id: Uuid) => `/users/${id}/role`,
  },
  geo: {
    buildings: '/buildings',
    buildingById: (id: Uuid) => `/buildings/${id}`,
    floors: (buildingId: Uuid) => `/buildings/${buildingId}/floors`,
    rooms: (floorId: Uuid) => `/floors/${floorId}/rooms`,
    pois: '/pois',
    search: '/search',
  },
  uploads: {
    presign: '/uploads/presign',
  },
  markers: {
    list: '/markers',
    create: '/markers',
    byId: (id: Uuid) => `/markers/${id}`,
    likes: (id: Uuid) => `/markers/${id}/likes`,
    resolve: (id: Uuid) => `/markers/${id}/resolve`,
    comments: (markerId: Uuid) => `/markers/${markerId}/comments`,
  },
  comments: {
    replies: (commentId: Uuid) => `/comments/${commentId}/replies`,
    byId: (commentId: Uuid) => `/comments/${commentId}`,
  },
  reports: {
    create: '/reports',
  },
  moderation: {
    queue: '/moderation/queue',
    reportById: (id: Uuid) => `/moderation/reports/${id}`,
    actions: '/moderation/actions',
  },
  notifications: {
    list: '/notifications',
    read: (id: Uuid) => `/notifications/${id}/read`,
    readAll: '/notifications/read-all',
  },
  realtime: {
    ticket: '/realtime/ticket',
  },
  system: {
    health: '/health',
    metrics: '/metrics',
  },
} as const;

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/**
 * Типизированная карта HTTP-контракта.
 * Ключ — "METHOD /path", значение — флаги доступа и типы запроса/ответа.
 * Query-параметры и path-параметры восстанавливаются из ROUTES и query-DTO.
 */
export interface ApiEndpoints {
  'POST /auth/register': { auth: false; request: RegisterRequest; response: AuthResult };
  'POST /auth/login': { auth: false; request: LoginRequest; response: AuthResult };
  'POST /auth/refresh': { auth: false; request: RefreshTokenRequest; response: AuthResult };
  'POST /auth/logout': { auth: true; request: LogoutRequest; response: void };
  'POST /users/me/password': { auth: true; request: ChangePasswordRequest; response: void };

  'GET /users/me': { auth: true; response: MeDto };
  'PATCH /users/me': { auth: true; request: UpdateProfileInput; response: MeDto };
  'GET /users/{id}': { auth: true; response: PublicProfileDto };
  'PATCH /users/{id}/role': { auth: true; request: ChangeRoleRequest; response: UserBriefDto };

  'GET /buildings': { auth: true; response: BuildingDto[] };
  'GET /buildings/{id}': { auth: true; response: BuildingDto };
  'GET /buildings/{id}/floors': { auth: true; response: FloorDto[] };
  'GET /floors/{id}/rooms': { auth: true; response: RoomDto[] };
  'GET /pois': { auth: true; query: PoiListQuery; response: Page<PoiDto> };
  'GET /search': { auth: true; query: SearchQuery; response: Page<SearchResultDto> };

  'POST /uploads/presign': { auth: true; request: PresignUploadRequest; response: PresignedUploadDto };

  'GET /markers': { auth: true; query: ListMarkersParams; response: Page<MarkerDto> };
  'POST /markers': { auth: true; request: CreateMarkerCommand; response: MarkerDto; idempotencyKey: true };
  'GET /markers/{id}': { auth: true; response: MarkerDto };
  'PATCH /markers/{id}': { auth: true; request: UpdateMarkerCommand; response: MarkerDto };
  'DELETE /markers/{id}': { auth: true; response: void };
  'POST /markers/{id}/likes': { auth: true; response: MarkerLikeDto };
  'DELETE /markers/{id}/likes': { auth: true; response: MarkerLikeDto };
  'POST /markers/{id}/resolve': { auth: true; response: MarkerDto };

  'GET /markers/{id}/comments': { auth: true; query: PaginationParams; response: Page<CommentDto> };
  'GET /comments/{id}': { auth: true; response: CommentDto };
  'GET /comments/{id}/replies': { auth: true; query: PaginationParams; response: Page<CommentDto> };
  'POST /markers/{id}/comments': { auth: true; request: CreateCommentRequest; response: CommentDto };
  'DELETE /comments/{id}': { auth: true; response: void };

  'POST /reports': { auth: true; request: CreateReportRequest; response: ReportDto };
  'GET /moderation/queue': { auth: true; query: ModerationQueueQuery; response: Page<ReportDto> };
  'GET /moderation/reports/{id}': { auth: true; response: ReportDto };
  'POST /moderation/actions': { auth: true; request: ApplyModerationActionRequest; response: ModerationActionDto };
  'GET /moderation/actions': { auth: true; query: PaginationParams; response: Page<ModerationActionDto> };

  'GET /notifications': { auth: true; query: NotificationListQuery; response: Page<NotificationDto> };
  'POST /notifications/{id}/read': { auth: true; response: void };
  'POST /notifications/read-all': { auth: true; response: void };

  'POST /realtime/ticket': { auth: true; response: RealtimeTicketDto };
}

/** Минимальная форма endpoint-контракта для типизации клиентов и роутеров. */
export interface ApiEndpointContract {
  auth: boolean;
  request?: unknown;
  query?: unknown;
  response: unknown;
  idempotencyKey?: boolean;
}

export type ApiRouteKey = keyof ApiEndpoints;

export type ApiRequest<K extends ApiRouteKey> =
  ApiEndpoints[K] extends { request: infer R } ? R : undefined;

export type ApiResponse<K extends ApiRouteKey> = ApiEndpoints[K] extends { response: infer R }
  ? R
  : never;

export type ApiQuery<K extends ApiRouteKey> =
  ApiEndpoints[K] extends { query: infer Q } ? Q : undefined;
