import {
  AUTH_POLICY,
  CACHE_POLICY,
  MARKER_LIMITS,
  PAGINATION,
  RATE_LIMITS,
  REALTIME_POLICY,
  ROLES,
  MARKER_TYPES,
  CONTENT_STATUSES,
  REPORT_STATUSES,
  REPORT_REASONS,
  MODERATION_ACTIONS,
  MODERATION_TARGET_TYPES,
  REPORT_TARGET_TYPES,
  NOTIFICATION_TYPES,
  SORT_ORDERS,
  UPLOAD_PURPOSES,
  ROUTES,
  type ApiRouteKey,
  type HttpMethod,
} from '@campus-map/shared';
import { WS_CLOSE_CODES, WS_PATH } from '../modules/rt/realtime.gateway';

type JsonSchema = Record<string, unknown>;

const ref = (name: string): JsonSchema => ({
  $ref: `#/components/schemas/${name}`,
});

const nullableString: JsonSchema = { type: ['string', 'null'] };
const nullableUuid: JsonSchema = { type: ['string', 'null'], format: 'uuid' };
const nullableDateTime: JsonSchema = { type: ['string', 'null'], format: 'date-time' };
const nullableBoolean: JsonSchema = { type: ['boolean', 'null'] };

function pageOf(name: string): JsonSchema {
  return {
    type: 'object',
    required: ['items', 'next_cursor'],
    properties: {
      items: { type: 'array', items: ref(name) },
      next_cursor: nullableString,
    },
  };
}

function dateTime(): JsonSchema {
  return { type: 'string', format: 'date-time' };
}

function enumSchema(name: string, values: readonly string[]): JsonSchema {
  return { title: name, type: 'string', enum: [...values] };
}

const schemas: Record<string, JsonSchema> = {
  Uuid: { title: 'Uuid', type: 'string', format: 'uuid' },
  Timestamp: { title: 'Timestamp', type: 'string', format: 'date-time' },
  PointDto: {
    type: 'object',
    required: ['lat', 'lon'],
    properties: {
      lat: { type: 'number', minimum: -90, maximum: 90 },
      lon: { type: 'number', minimum: -180, maximum: 180 },
    },
  },
  Role: enumSchema('Role', ROLES),
  MarkerType: enumSchema('MarkerType', MARKER_TYPES),
  ContentStatus: enumSchema('ContentStatus', CONTENT_STATUSES),
  ReportStatus: enumSchema('ReportStatus', REPORT_STATUSES),
  ReportReason: enumSchema('ReportReason', REPORT_REASONS),
  ModerationAction: enumSchema('ModerationAction', MODERATION_ACTIONS),
  ModerationTargetType: enumSchema('ModerationTargetType', MODERATION_TARGET_TYPES),
  ReportTargetType: enumSchema('ReportTargetType', REPORT_TARGET_TYPES),
  NotificationType: enumSchema('NotificationType', NOTIFICATION_TYPES),
  SortOrder: enumSchema('SortOrder', SORT_ORDERS),
  UploadPurpose: enumSchema('UploadPurpose', UPLOAD_PURPOSES),
  ProblemFieldError: {
    type: 'object',
    required: ['field', 'code', 'message'],
    properties: {
      field: { type: 'string' },
      code: { type: 'string' },
      message: { type: 'string' },
    },
  },
  ProblemDetails: {
    type: 'object',
    required: ['type', 'title', 'status', 'code', 'request_id'],
    properties: {
      type: { type: 'string', format: 'uri' },
      title: { type: 'string' },
      status: { type: 'integer' },
      code: { type: 'string' },
      request_id: { type: 'string' },
      detail: { type: 'string' },
      fields: {
        type: 'array',
        items: ref('ProblemFieldError'),
      },
    },
  },
  PrivacySettingsDto: {
    type: 'object',
    required: ['show_faculty', 'show_course', 'show_activity'],
    properties: {
      show_faculty: { type: 'boolean' },
      show_course: { type: 'boolean' },
      show_activity: { type: 'boolean' },
    },
  },
  UserBriefDto: {
    type: 'object',
    required: [
      'id',
      'username',
      'display_name',
      'avatar_url',
      'role',
      'is_official',
    ],
    properties: {
      id: ref('Uuid'),
      username: { type: 'string' },
      display_name: { type: 'string' },
      avatar_url: nullableString,
      role: ref('Role'),
      is_official: { type: 'boolean' },
    },
  },
  MeDto: {
    allOf: [
      ref('UserBriefDto'),
      {
        type: 'object',
        required: ['faculty', 'course', 'privacy_settings', 'created_at'],
        properties: {
          faculty: nullableString,
          course: { type: ['integer', 'null'] },
          privacy_settings: ref('PrivacySettingsDto'),
          created_at: ref('Timestamp'),
        },
      },
    ],
  },
  PublicProfileDto: {
    allOf: [
      ref('UserBriefDto'),
      {
        type: 'object',
        required: ['faculty', 'course', 'last_seen_at'],
        properties: {
          faculty: nullableString,
          course: { type: ['integer', 'null'] },
          last_seen_at: nullableDateTime,
        },
      },
    ],
  },
  UpdateProfileInput: {
    type: 'object',
    properties: {
      display_name: { type: 'string', minLength: 1, maxLength: 50 },
      faculty: nullableString,
      course: { type: ['integer', 'null'], minimum: 1, maximum: 6 },
      avatar_url: nullableString,
      privacy_settings: {
        type: 'object',
        properties: {
          show_faculty: { type: 'boolean' },
          show_course: { type: 'boolean' },
          show_activity: { type: 'boolean' },
        },
      },
    },
  },
  ChangeRoleRequest: {
    type: 'object',
    required: ['role'],
    properties: { role: ref('Role') },
  },
  RegisterRequest: {
    type: 'object',
    required: ['username', 'password'],
    properties: {
      username: { type: 'string', minLength: 3, maxLength: 32 },
      password: { type: 'string', minLength: 8, maxLength: 72 },
      display_name: { type: 'string', minLength: 1, maxLength: 50 },
    },
  },
  LoginRequest: {
    type: 'object',
    required: ['username', 'password'],
    properties: {
      username: { type: 'string' },
      password: { type: 'string' },
      captcha_token: { type: 'string' },
    },
  },
  RefreshTokenRequest: {
    type: 'object',
    required: ['refresh_token'],
    properties: { refresh_token: { type: 'string' } },
  },
  LogoutRequest: {
    type: 'object',
    required: ['refresh_token'],
    properties: { refresh_token: { type: 'string' } },
  },
  ChangePasswordRequest: {
    type: 'object',
    required: ['current_password', 'new_password'],
    properties: {
      current_password: { type: 'string' },
      new_password: { type: 'string', minLength: 8, maxLength: 72 },
    },
  },
  AuthResult: {
    type: 'object',
    required: ['user', 'access_token', 'token_type', 'expires_in', 'refresh_token'],
    properties: {
      user: ref('MeDto'),
      access_token: { type: 'string' },
      token_type: { const: 'Bearer' },
      expires_in: { type: 'integer', const: AUTH_POLICY.accessTokenTtlSeconds },
      refresh_token: { type: 'string' },
    },
  },
  BuildingDto: {
    type: 'object',
    required: ['id', 'name', 'address', 'outline', 'floors_count'],
    properties: {
      id: ref('Uuid'),
      name: { type: 'string' },
      address: { type: 'string' },
      outline: {
        type: 'object',
        required: ['type', 'coordinates'],
        properties: {
          type: { const: 'Polygon' },
          coordinates: {
            type: 'array',
            items: {
              type: 'array',
              items: { type: 'array', items: { type: 'number' } },
            },
          },
        },
      },
      floors_count: { type: 'integer' },
    },
  },
  FloorDto: {
    type: 'object',
    required: ['id', 'building_id', 'level', 'plan_url'],
    properties: {
      id: ref('Uuid'),
      building_id: ref('Uuid'),
      level: { type: 'integer' },
      plan_url: nullableString,
    },
  },
  RoomDto: {
    type: 'object',
    required: ['id', 'floor_id', 'number', 'name', 'location'],
    properties: {
      id: ref('Uuid'),
      floor_id: ref('Uuid'),
      number: { type: 'string' },
      name: { type: 'string' },
      location: ref('PointDto'),
    },
  },
  PoiDto: {
    type: 'object',
    required: ['id', 'building_id', 'floor_id', 'name', 'category', 'location'],
    properties: {
      id: ref('Uuid'),
      building_id: nullableUuid,
      floor_id: nullableUuid,
      name: { type: 'string' },
      category: { type: 'string' },
      location: ref('PointDto'),
    },
  },
  SearchResultDto: {
    type: 'object',
    required: ['kind', 'id', 'title', 'subtitle', 'location', 'building_id'],
    properties: {
      kind: { type: 'string', enum: ['building', 'room', 'poi'] },
      id: ref('Uuid'),
      title: { type: 'string' },
      subtitle: nullableString,
      location: ref('PointDto'),
      building_id: nullableUuid,
    },
  },
  MarkerPhotoDto: {
    type: 'object',
    required: ['id', 'url', 'sort_order'],
    properties: {
      id: ref('Uuid'),
      url: { type: 'string' },
      sort_order: { type: 'integer' },
    },
  },
  PhotoUploadRef: {
    type: 'object',
    required: ['storage_key', 'sort_order'],
    properties: {
      storage_key: { type: 'string' },
      sort_order: { type: 'integer', minimum: 0 },
    },
  },
  MarkerDto: {
    type: 'object',
    required: [
      'id',
      'type',
      'text',
      'location',
      'status',
      'author',
      'photos',
      'event_starts_at',
      'question_deadline',
      'incident_is_dangerous',
      'resolved_at',
      'expires_at',
      'is_expired',
      'likes_count',
      'liked_by_me',
      'comments_count',
      'distance_m',
      'created_at',
      'updated_at',
    ],
    properties: {
      id: ref('Uuid'),
      type: ref('MarkerType'),
      text: { type: 'string' },
      location: ref('PointDto'),
      status: ref('ContentStatus'),
      author: ref('UserBriefDto'),
      photos: { type: 'array', items: ref('MarkerPhotoDto') },
      event_starts_at: nullableDateTime,
      question_deadline: nullableDateTime,
      incident_is_dangerous: nullableBoolean,
      resolved_at: nullableDateTime,
      expires_at: ref('Timestamp'),
      is_expired: { type: 'boolean' },
      likes_count: { type: 'integer' },
      liked_by_me: { type: 'boolean' },
      comments_count: { type: 'integer' },
      distance_m: { type: ['number', 'null'] },
      created_at: ref('Timestamp'),
      updated_at: ref('Timestamp'),
    },
  },
  CreateMarkerCommand: {
    type: 'object',
    required: ['type', 'text', 'location'],
    properties: {
      type: ref('MarkerType'),
      text: { type: 'string', minLength: 1, maxLength: MARKER_LIMITS.textMaxLength },
      location: ref('PointDto'),
      event_starts_at: dateTime(),
      question_deadline: dateTime(),
      incident_is_dangerous: { type: 'boolean' },
      photos: {
        type: 'array',
        maxItems: MARKER_LIMITS.maxPhotos,
        items: ref('PhotoUploadRef'),
      },
    },
  },
  UpdateMarkerCommand: {
    type: 'object',
    properties: {
      text: { type: 'string', minLength: 1, maxLength: MARKER_LIMITS.textMaxLength },
      location: ref('PointDto'),
      event_starts_at: dateTime(),
      question_deadline: dateTime(),
      incident_is_dangerous: { type: 'boolean' },
      photos: {
        type: 'array',
        maxItems: MARKER_LIMITS.maxPhotos,
        items: ref('PhotoUploadRef'),
      },
    },
  },
  MarkerLikeDto: {
    type: 'object',
    required: ['likes_count', 'liked_by_me'],
    properties: {
      likes_count: { type: 'integer' },
      liked_by_me: { type: 'boolean' },
    },
  },
  CommentDto: {
    type: 'object',
    required: [
      'id',
      'marker_id',
      'parent_id',
      'author',
      'text',
      'status',
      'mentions',
      'replies_count',
      'created_at',
    ],
    properties: {
      id: ref('Uuid'),
      marker_id: ref('Uuid'),
      parent_id: nullableUuid,
      author: ref('UserBriefDto'),
      text: { type: 'string' },
      status: ref('ContentStatus'),
      mentions: { type: 'array', items: ref('UserBriefDto') },
      replies_count: { type: 'integer' },
      created_at: ref('Timestamp'),
    },
  },
  CreateCommentRequest: {
    type: 'object',
    required: ['text'],
    properties: {
      text: { type: 'string', minLength: 1, maxLength: 1000 },
      parent_id: ref('Uuid'),
    },
  },
  ReportTargetDto: {
    type: 'object',
    required: ['type', 'id', 'preview'],
    properties: {
      type: ref('ReportTargetType'),
      id: ref('Uuid'),
      preview: { type: 'string' },
    },
  },
  ReportDto: {
    type: 'object',
    required: ['id', 'reporter', 'target', 'reason', 'status', 'created_at'],
    properties: {
      id: ref('Uuid'),
      reporter: ref('UserBriefDto'),
      target: ref('ReportTargetDto'),
      reason: ref('ReportReason'),
      status: ref('ReportStatus'),
      created_at: ref('Timestamp'),
    },
  },
  ModerationActionDto: {
    type: 'object',
    required: [
      'id',
      'moderator',
      'report_id',
      'target_type',
      'target_id',
      'action',
      'reason',
      'created_at',
    ],
    properties: {
      id: ref('Uuid'),
      moderator: ref('UserBriefDto'),
      report_id: nullableUuid,
      target_type: ref('ModerationTargetType'),
      target_id: ref('Uuid'),
      action: ref('ModerationAction'),
      reason: { type: 'string' },
      created_at: ref('Timestamp'),
    },
  },
  CreateReportRequest: {
    type: 'object',
    required: ['reason'],
    properties: {
      marker_id: ref('Uuid'),
      comment_id: ref('Uuid'),
      reason: ref('ReportReason'),
    },
  },
  ApplyModerationActionRequest: {
    type: 'object',
    required: ['target_type', 'target_id', 'action', 'reason'],
    properties: {
      report_id: ref('Uuid'),
      target_type: ref('ModerationTargetType'),
      target_id: ref('Uuid'),
      action: ref('ModerationAction'),
      reason: { type: 'string', minLength: 1, maxLength: 1000 },
    },
  },
  NotificationDto: {
    type: 'object',
    required: ['id', 'type', 'actor', 'marker_id', 'comment_id', 'is_read', 'created_at'],
    properties: {
      id: ref('Uuid'),
      type: ref('NotificationType'),
      actor: {
        oneOf: [ref('UserBriefDto'), { type: 'null' }],
      },
      marker_id: nullableUuid,
      comment_id: nullableUuid,
      is_read: { type: 'boolean' },
      created_at: ref('Timestamp'),
    },
  },
  PresignUploadRequest: {
    type: 'object',
    required: ['purpose', 'content_type', 'size_bytes'],
    properties: {
      purpose: ref('UploadPurpose'),
      content_type: { type: 'string' },
      size_bytes: { type: 'integer', minimum: 1 },
    },
  },
  PresignedUploadDto: {
    type: 'object',
    required: ['upload_url', 'method', 'storage_key', 'expires_at', 'max_size_bytes'],
    properties: {
      upload_url: { type: 'string', format: 'uri' },
      method: { const: 'PUT' },
      storage_key: { type: 'string' },
      expires_at: ref('Timestamp'),
      max_size_bytes: { type: 'integer' },
    },
  },
  RealtimeTicketDto: {
    type: 'object',
    required: ['ticket', 'expires_in', 'url'],
    properties: {
      ticket: { type: 'string' },
      expires_in: { type: 'integer', const: AUTH_POLICY.realtimeTicketTtlSeconds },
      url: { type: 'string', format: 'uri' },
    },
  },
};

type ParamSpec = {
  name: string;
  in: 'path' | 'query' | 'header';
  required?: boolean;
  description?: string;
  schema: JsonSchema;
};

const paginationParams: ParamSpec[] = [
  {
    name: 'limit',
    in: 'query',
    schema: {
      type: 'integer',
      minimum: PAGINATION.minLimit,
      maximum: PAGINATION.maxLimit,
      default: PAGINATION.defaultLimit,
    },
  },
  { name: 'cursor', in: 'query', schema: { type: 'string' } },
];

const markerQueryParams: ParamSpec[] = [
  ...paginationParams,
  {
    name: 'bbox',
    in: 'query',
    description: 'minLat,minLon,maxLat,maxLon; взаимоисключающий с near',
    schema: { type: 'string' },
  },
  {
    name: 'near',
    in: 'query',
    description: 'lat,lon; радиус задаётся radius (100 | 300 | 1000)',
    schema: { type: 'string' },
  },
  {
    name: 'radius',
    in: 'query',
    schema: { type: 'integer', enum: [100, 300, 1000] },
  },
  {
    name: 'type',
    in: 'query',
    description: 'Список типов через запятую',
    schema: { type: 'string' },
  },
  { name: 'from', in: 'query', schema: ref('Timestamp') },
  { name: 'to', in: 'query', schema: ref('Timestamp') },
  { name: 'author_id', in: 'query', schema: ref('Uuid') },
  { name: 'sort', in: 'query', schema: ref('SortOrder') },
  {
    name: 'include_hidden',
    in: 'query',
    description: 'Только модератор/администратор',
    schema: { type: 'boolean' },
  },
  { name: 'include_expired', in: 'query', schema: { type: 'boolean' } },
];

const poiQueryParams: ParamSpec[] = [
  ...paginationParams,
  { name: 'bbox', in: 'query', schema: { type: 'string' } },
  { name: 'building_id', in: 'query', schema: ref('Uuid') },
  { name: 'floor_id', in: 'query', schema: ref('Uuid') },
  { name: 'category', in: 'query', schema: { type: 'string' } },
];

const searchQueryParams: ParamSpec[] = [
  {
    name: 'q',
    in: 'query',
    required: true,
    schema: { type: 'string', minLength: 3 },
  },
  ...paginationParams,
];

type OperationSpec = {
  key:
    | ApiRouteKey
    | 'PUT /uploads/local/{token}'
    | 'GET /uploads/files/{token}'
    | 'GET /openapi.json';
  method: HttpMethod | 'GET' | 'PUT';
  path: string;
  tag: string;
  operationId: string;
  summary: string;
  auth: boolean;
  requestSchema?: string;
  responseSchema?: JsonSchema;
  successStatus?: number;
  noContent?: boolean;
  query?: ParamSpec[];
  headers?: ParamSpec[];
  description?: string;
};

const idempotencyHeader: ParamSpec = {
  name: 'Idempotency-Key',
  in: 'header',
  description: 'Повтор в течение 24 часов возвращает исходный ответ',
  schema: { type: 'string', maxLength: 200 },
};

const ifNoneMatchHeader: ParamSpec = {
  name: 'If-None-Match',
  in: 'header',
  schema: { type: 'string' },
};

const operations: OperationSpec[] = [
  // ACC
  {
    key: 'POST /auth/register',
    method: 'POST',
    path: ROUTES.auth.register,
    tag: 'ACC',
    operationId: 'authRegister',
    summary: 'Регистрация пользователя',
    auth: false,
    requestSchema: 'RegisterRequest',
    responseSchema: ref('AuthResult'),
    successStatus: 201,
  },
  {
    key: 'POST /auth/login',
    method: 'POST',
    path: ROUTES.auth.login,
    tag: 'ACC',
    operationId: 'authLogin',
    summary: 'Вход по username и паролю',
    auth: false,
    requestSchema: 'LoginRequest',
    responseSchema: ref('AuthResult'),
  },
  {
    key: 'POST /auth/refresh',
    method: 'POST',
    path: ROUTES.auth.refresh,
    tag: 'ACC',
    operationId: 'authRefresh',
    summary: 'Ротация refresh-токена',
    auth: false,
    requestSchema: 'RefreshTokenRequest',
    responseSchema: ref('AuthResult'),
  },
  {
    key: 'POST /auth/logout',
    method: 'POST',
    path: ROUTES.auth.logout,
    tag: 'ACC',
    operationId: 'authLogout',
    summary: 'Выход и отзыв сессии',
    auth: true,
    requestSchema: 'LogoutRequest',
    noContent: true,
    successStatus: 204,
  },
  {
    key: 'POST /users/me/password',
    method: 'POST',
    path: ROUTES.users.changePassword,
    tag: 'ACC',
    operationId: 'usersChangePassword',
    summary: 'Смена пароля с отзывом остальных сессий',
    auth: true,
    requestSchema: 'ChangePasswordRequest',
    noContent: true,
    successStatus: 204,
  },
  {
    key: 'GET /users/me',
    method: 'GET',
    path: ROUTES.users.me,
    tag: 'ACC',
    operationId: 'usersMe',
    summary: 'Собственный профиль',
    auth: true,
    responseSchema: ref('MeDto'),
  },
  {
    key: 'PATCH /users/me',
    method: 'PATCH',
    path: ROUTES.users.me,
    tag: 'ACC',
    operationId: 'usersUpdateMe',
    summary: 'Обновление профиля и настроек приватности',
    auth: true,
    requestSchema: 'UpdateProfileInput',
    responseSchema: ref('MeDto'),
  },
  {
    key: 'GET /users/{id}',
    method: 'GET',
    path: ROUTES.users.byId('{id}'),
    tag: 'ACC',
    operationId: 'usersById',
    summary: 'Публичный профиль пользователя',
    auth: true,
    responseSchema: ref('PublicProfileDto'),
  },
  {
    key: 'PATCH /users/{id}/role',
    method: 'PATCH',
    path: ROUTES.users.role('{id}'),
    tag: 'ACC',
    operationId: 'usersChangeRole',
    summary: 'Назначение роли (только администратор)',
    auth: true,
    requestSchema: 'ChangeRoleRequest',
    responseSchema: ref('UserBriefDto'),
  },
  // GEODATA
  {
    key: 'GET /buildings',
    method: 'GET',
    path: ROUTES.geo.buildings,
    tag: 'GEODATA',
    operationId: 'geoBuildings',
    summary: 'Список корпусов',
    auth: true,
    responseSchema: { type: 'array', items: ref('BuildingDto') },
    headers: [ifNoneMatchHeader],
  },
  {
    key: 'GET /buildings/{id}',
    method: 'GET',
    path: ROUTES.geo.buildingById('{id}'),
    tag: 'GEODATA',
    operationId: 'geoBuildingById',
    summary: 'Корпус по идентификатору',
    auth: true,
    responseSchema: ref('BuildingDto'),
    headers: [ifNoneMatchHeader],
  },
  {
    key: 'GET /buildings/{id}/floors',
    method: 'GET',
    path: ROUTES.geo.floors('{id}'),
    tag: 'GEODATA',
    operationId: 'geoFloors',
    summary: 'Этажи корпуса с планами',
    auth: true,
    responseSchema: { type: 'array', items: ref('FloorDto') },
    headers: [ifNoneMatchHeader],
  },
  {
    key: 'GET /floors/{id}/rooms',
    method: 'GET',
    path: ROUTES.geo.rooms('{id}'),
    tag: 'GEODATA',
    operationId: 'geoRooms',
    summary: 'Аудитории этажа',
    auth: true,
    responseSchema: { type: 'array', items: ref('RoomDto') },
    headers: [ifNoneMatchHeader],
  },
  {
    key: 'GET /pois',
    method: 'GET',
    path: ROUTES.geo.pois,
    tag: 'GEODATA',
    operationId: 'geoPois',
    summary: 'POI кампуса',
    auth: true,
    query: poiQueryParams,
    responseSchema: pageOf('PoiDto'),
    headers: [ifNoneMatchHeader],
  },
  {
    key: 'GET /search',
    method: 'GET',
    path: ROUTES.geo.search,
    tag: 'GEODATA',
    operationId: 'geoSearch',
    summary: 'Поиск по корпусам, аудиториям и POI',
    auth: true,
    query: searchQueryParams,
    responseSchema: pageOf('SearchResultDto'),
  },
  // CONTENT: uploads
  {
    key: 'POST /uploads/presign',
    method: 'POST',
    path: ROUTES.uploads.presign,
    tag: 'CONTENT',
    operationId: 'uploadsPresign',
    summary: 'Подписанный URL для загрузки файла',
    auth: true,
    requestSchema: 'PresignUploadRequest',
    responseSchema: ref('PresignedUploadDto'),
    successStatus: 201,
  },
  {
    key: 'PUT /uploads/local/{token}',
    method: 'PUT',
    path: '/uploads/local/{token}',
    tag: 'CONTENT',
    operationId: 'uploadsLocalPut',
    summary: 'Локальная загрузка по подписанной ссылке (PoC)',
    description: 'Доступ без JWT по HMAC-подписанному токену из presign.',
    auth: false,
    successStatus: 200,
    responseSchema: {
      type: 'object',
      required: ['ok'],
      properties: { ok: { const: true } },
    },
  },
  {
    key: 'GET /uploads/files/{token}',
    method: 'GET',
    path: '/uploads/files/{token}',
    tag: 'CONTENT',
    operationId: 'uploadsFilesGet',
    summary: 'Скачивание файла по подписанной ссылке (PoC)',
    description: 'Доступ без JWT по HMAC-подписанному токену.',
    auth: false,
    responseSchema: { type: 'string', format: 'binary' },
    successStatus: 200,
    headers: [ifNoneMatchHeader],
  },
  // CONTENT: markers
  {
    key: 'GET /markers',
    method: 'GET',
    path: ROUTES.markers.list,
    tag: 'CONTENT',
    operationId: 'markersList',
    summary: 'Список меток с фильтрами и курсорной пагинацией',
    auth: true,
    query: markerQueryParams,
    responseSchema: pageOf('MarkerDto'),
  },
  {
    key: 'POST /markers',
    method: 'POST',
    path: ROUTES.markers.create,
    tag: 'CONTENT',
    operationId: 'markersCreate',
    summary: 'Создание метки',
    auth: true,
    requestSchema: 'CreateMarkerCommand',
    responseSchema: ref('MarkerDto'),
    successStatus: 201,
    headers: [idempotencyHeader],
  },
  {
    key: 'GET /markers/{id}',
    method: 'GET',
    path: ROUTES.markers.byId('{id}'),
    tag: 'CONTENT',
    operationId: 'markersGet',
    summary: 'Метка по идентификатору',
    auth: true,
    responseSchema: ref('MarkerDto'),
  },
  {
    key: 'PATCH /markers/{id}',
    method: 'PATCH',
    path: ROUTES.markers.byId('{id}'),
    tag: 'CONTENT',
    operationId: 'markersUpdate',
    summary: 'Редактирование метки (кроме типа)',
    auth: true,
    requestSchema: 'UpdateMarkerCommand',
    responseSchema: ref('MarkerDto'),
  },
  {
    key: 'DELETE /markers/{id}',
    method: 'DELETE',
    path: ROUTES.markers.byId('{id}'),
    tag: 'CONTENT',
    operationId: 'markersDelete',
    summary: 'Мягкое удаление метки',
    auth: true,
    noContent: true,
    successStatus: 204,
  },
  {
    key: 'POST /markers/{id}/likes',
    method: 'POST',
    path: ROUTES.markers.likes('{id}'),
    tag: 'CONTENT',
    operationId: 'markersLike',
    summary: 'Поставить лайк',
    auth: true,
    successStatus: 200,
    responseSchema: ref('MarkerLikeDto'),
  },
  {
    key: 'DELETE /markers/{id}/likes',
    method: 'DELETE',
    path: ROUTES.markers.likes('{id}'),
    tag: 'CONTENT',
    operationId: 'markersUnlike',
    summary: 'Убрать лайк',
    auth: true,
    successStatus: 200,
    responseSchema: ref('MarkerLikeDto'),
  },
  {
    key: 'POST /markers/{id}/resolve',
    method: 'POST',
    path: ROUTES.markers.resolve('{id}'),
    tag: 'CONTENT',
    operationId: 'markersResolve',
    summary: 'Закрыть вопрос как решённый',
    auth: true,
    successStatus: 200,
    responseSchema: ref('MarkerDto'),
  },
  // CONTENT: comments
  {
    key: 'GET /markers/{id}/comments',
    method: 'GET',
    path: ROUTES.markers.comments('{id}'),
    tag: 'CONTENT',
    operationId: 'commentsList',
    summary: 'Корневые комментарии метки',
    auth: true,
    query: paginationParams,
    responseSchema: pageOf('CommentDto'),
  },
  {
    key: 'POST /markers/{id}/comments',
    method: 'POST',
    path: ROUTES.markers.comments('{id}'),
    tag: 'CONTENT',
    operationId: 'commentsCreate',
    summary: 'Новый комментарий или ответ',
    auth: true,
    requestSchema: 'CreateCommentRequest',
    responseSchema: ref('CommentDto'),
    successStatus: 201,
  },
  {
    key: 'GET /comments/{id}',
    method: 'GET',
    path: ROUTES.comments.byId('{id}'),
    tag: 'CONTENT',
    operationId: 'commentsGet',
    summary: 'Комментарий по идентификатору',
    auth: true,
    responseSchema: ref('CommentDto'),
  },
  {
    key: 'GET /comments/{id}/replies',
    method: 'GET',
    path: ROUTES.comments.replies('{id}'),
    tag: 'CONTENT',
    operationId: 'commentsReplies',
    summary: 'Ответы на комментарий',
    auth: true,
    query: paginationParams,
    responseSchema: pageOf('CommentDto'),
  },
  {
    key: 'DELETE /comments/{id}',
    method: 'DELETE',
    path: ROUTES.comments.byId('{id}'),
    tag: 'CONTENT',
    operationId: 'commentsDelete',
    summary: 'Мягкое удаление комментария',
    auth: true,
    noContent: true,
    successStatus: 204,
  },
  // CONTENT: notifications
  {
    key: 'GET /notifications',
    method: 'GET',
    path: ROUTES.notifications.list,
    tag: 'CONTENT',
    operationId: 'notificationsList',
    summary: 'Уведомления пользователя',
    auth: true,
    query: [
      ...paginationParams,
      { name: 'unread_only', in: 'query', schema: { type: 'boolean' } },
    ],
    responseSchema: pageOf('NotificationDto'),
  },
  {
    key: 'POST /notifications/{id}/read',
    method: 'POST',
    path: ROUTES.notifications.read('{id}'),
    tag: 'CONTENT',
    operationId: 'notificationsRead',
    summary: 'Отметить уведомление прочитанным',
    auth: true,
    noContent: true,
    successStatus: 204,
  },
  {
    key: 'POST /notifications/read-all',
    method: 'POST',
    path: ROUTES.notifications.readAll,
    tag: 'CONTENT',
    operationId: 'notificationsReadAll',
    summary: 'Отметить все уведомления прочитанными',
    auth: true,
    noContent: true,
    successStatus: 204,
  },
  // MOD
  {
    key: 'POST /reports',
    method: 'POST',
    path: ROUTES.reports.create,
    tag: 'MOD',
    operationId: 'reportsCreate',
    summary: 'Жалоба на метку или комментарий',
    auth: true,
    requestSchema: 'CreateReportRequest',
    responseSchema: ref('ReportDto'),
    successStatus: 201,
  },
  {
    key: 'GET /moderation/queue',
    method: 'GET',
    path: ROUTES.moderation.queue,
    tag: 'MOD',
    operationId: 'moderationQueue',
    summary: 'Очередь жалоб (модератор/администратор)',
    auth: true,
    query: [
      ...paginationParams,
      { name: 'status', in: 'query', schema: ref('ReportStatus') },
    ],
    responseSchema: pageOf('ReportDto'),
  },
  {
    key: 'GET /moderation/reports/{id}',
    method: 'GET',
    path: ROUTES.moderation.reportById('{id}'),
    tag: 'MOD',
    operationId: 'moderationReportById',
    summary: 'Жалоба по идентификатору',
    auth: true,
    responseSchema: ref('ReportDto'),
  },
  {
    key: 'POST /moderation/actions',
    method: 'POST',
    path: ROUTES.moderation.actions,
    tag: 'MOD',
    operationId: 'moderationApplyAction',
    summary: 'Действие модератора с записью в аудит-лог',
    auth: true,
    requestSchema: 'ApplyModerationActionRequest',
    responseSchema: ref('ModerationActionDto'),
    successStatus: 201,
  },
  {
    key: 'GET /moderation/actions',
    method: 'GET',
    path: ROUTES.moderation.actions,
    tag: 'MOD',
    operationId: 'moderationHistory',
    summary: 'Аудит-лог действий модерации',
    auth: true,
    query: paginationParams,
    responseSchema: pageOf('ModerationActionDto'),
  },
  // RT
  {
    key: 'POST /realtime/ticket',
    method: 'POST',
    path: ROUTES.realtime.ticket,
    tag: 'RT',
    operationId: 'realtimeTicket',
    summary: 'Одноразовый тикет для WebSocket (60 секунд)',
    auth: true,
    responseSchema: ref('RealtimeTicketDto'),
    successStatus: 201,
  },
  // System
  {
    key: 'GET /openapi.json',
    method: 'GET',
    path: '/openapi.json',
    tag: 'System',
    operationId: 'openapiDocument',
    summary: 'OpenAPI 3.1 спецификация',
    auth: false,
    responseSchema: { type: 'object' },
  },
];

const problemContent = {
  'application/problem+json': {
    schema: ref('ProblemDetails'),
  },
};

const commonErrorResponses: Record<string, unknown> = {
  '400': {
    description: 'Некорректный запрос (ProblemDetails)',
    content: problemContent,
  },
  '401': {
    description: 'Требуется аутентификация или токен недействителен',
    content: problemContent,
  },
  '403': {
    description: 'Недостаточно прав или пользователь заблокирован',
    content: problemContent,
  },
  '404': {
    description: 'Объект не найден или скрыт',
    content: problemContent,
  },
  '409': {
    description: 'Конфликт состояния (дубль, истёкшая метка и т.п.)',
    content: problemContent,
  },
  '422': {
    description: 'Ошибка валидации',
    content: problemContent,
  },
  '423': {
    description: 'Учётная запись заблокирована',
    content: problemContent,
    headers: {
      'Retry-After': { schema: { type: 'integer' }, description: 'Секунд до разблокировки' },
    },
  },
  '429': {
    description: 'Превышен лимит запросов или требуется капча',
    content: problemContent,
    headers: {
      'Retry-After': { schema: { type: 'integer' }, description: 'Секунд до повтора' },
    },
  },
  '500': {
    description: 'Внутренняя ошибка сервера',
    content: problemContent,
  },
};

function pathParams(path: string): ParamSpec[] {
  const params: ParamSpec[] = [];
  for (const match of path.matchAll(/\{([^}]+)\}/g)) {
    const name = match[1]!;
    params.push({
      name,
      in: 'path',
      required: true,
      schema:
        name === 'id'
          ? { type: 'string', format: 'uuid' }
          : { type: 'string' },
    });
  }
  return params;
}

function buildOperation(spec: OperationSpec): Record<string, unknown> {
  const parameters: Record<string, unknown>[] = [
    ...pathParams(spec.path).map((param) => ({ ...param })),
    ...(spec.query ?? []).map((param) => ({ ...param })),
    ...(spec.headers ?? []).map((param) => ({
      name: param.name,
      in: 'header',
      required: param.required ?? false,
      ...(param.description ? { description: param.description } : {}),
      schema: param.schema,
    })),
  ];
  const responses: Record<string, unknown> = {};
  if (spec.noContent) {
    responses[String(spec.successStatus ?? 204)] = {
      description: 'Успешно, без тела ответа',
      headers: {
        'X-Request-Id': { schema: { type: 'string' } },
      },
    };
  } else {
    const status = String(spec.successStatus ?? 200);
    responses[status] = {
      description: 'Успешный ответ',
      headers: {
        'X-Request-Id': { schema: { type: 'string' } },
      },
      ...(spec.responseSchema
        ? {
            content: {
              'application/json': {
                schema: spec.responseSchema,
              },
            },
          }
        : {}),
    };
  }
  for (const [status, error] of Object.entries(commonErrorResponses)) {
    if (status === '401' && !spec.auth) continue;
    responses[status] = error;
  }
  const operation: Record<string, unknown> = {
    tags: [spec.tag],
    operationId: spec.operationId,
    summary: spec.summary,
    ...(spec.description ? { description: spec.description } : {}),
    security: spec.auth ? [{ bearerAuth: [] }] : [],
    ...(parameters.length > 0 ? { parameters } : {}),
    ...(spec.requestSchema
      ? {
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: ref(spec.requestSchema),
              },
            },
          },
        }
      : {}),
    responses,
  };
  return operation;
}

export function buildOpenApiDocument(): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const spec of operations) {
    paths[spec.path] ??= {};
    paths[spec.path]![spec.method.toLowerCase()] = buildOperation(spec);
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'Campus Map API',
      version: '1.0.0',
      description: [
        'REST API `/api/v1` и WebSocket-протокол `/ws` Campus Map.',
        'Ошибки возвращаются в формате RFC 7807 `application/problem+json`.',
        'Публичные методы — только регистрация, вход, refresh, подписанные ссылки загрузки и эта спецификация.',
      ].join(' '),
    },
    servers: [
      {
        url: '/api/v1',
        description: 'Локальный PoC: http://localhost:3000/api/v1 или LAN IP',
      },
    ],
    tags: [
      { name: 'ACC', description: 'Аутентификация, сессии, профиль и роли' },
      { name: 'GEODATA', description: 'Корпуса, этажи, аудитории, POI и поиск' },
      { name: 'CONTENT', description: 'Метки, фото, комментарии и уведомления' },
      { name: 'MOD', description: 'Жалобы, модерация и аудит-лог' },
      { name: 'RT', description: 'Realtime-тикеты и WebSocket' },
      { name: 'System', description: 'Спецификация и служебные данные' },
    ],
    paths,
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Access-токен JWT на 15 минут (поля sub, role, sid)',
        },
      },
      schemas,
    },
    'x-cache-policy': CACHE_POLICY,
    'x-rate-limits': RATE_LIMITS,
    'x-websocket': {
      path: WS_PATH,
      ticketEndpoint: `POST /api/v1${ROUTES.realtime.ticket}`,
      ticketTtlSeconds: AUTH_POLICY.realtimeTicketTtlSeconds,
      heartbeatIntervalMs: REALTIME_POLICY.heartbeatIntervalMs,
      heartbeatTimeoutMs: REALTIME_POLICY.heartbeatTimeoutMs,
      clientOperations: ['subscribe', 'unsubscribe', 'resume', 'ping'],
      serverOperations: ['event', 'pong', 'error'],
      closeCodes: WS_CLOSE_CODES,
      eventTypes: [
        'marker.created',
        'marker.updated',
        'marker.hidden',
        'marker.resolved',
        'marker.expired',
        'marker.likes_updated',
        'comment.created',
        'comment.hidden',
        'notification.mention',
        'user.blocked',
        'resync_required',
      ],
    },
  };
}

/** Список операций спецификации (используется тестами контракта). */
export function openApiOperationKeys(): string[] {
  return operations.map(
    (spec) => `${spec.method.toUpperCase()} ${spec.path}`,
  );
}
