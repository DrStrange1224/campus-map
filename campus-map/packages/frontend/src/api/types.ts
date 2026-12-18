import type {
  ApplyModerationActionRequest,
  AuthResult,
  BuildingDto,
  ChangePasswordRequest,
  CommentDto,
  CreateCommentRequest,
  CreateMarkerCommand,
  CreateReportRequest,
  FloorDto,
  ListMarkersParams,
  LoginRequest,
  MarkerDto,
  MarkerLikeDto,
  MeDto,
  ModerationActionDto,
  ModerationQueueQuery,
  NotificationDto,
  NotificationListQuery,
  Page,
  PaginationParams,
  PoiDto,
  PoiListQuery,
  PresignedUploadDto,
  PresignUploadRequest,
  PublicProfileDto,
  RealtimeEventMessage,
  RealtimeRoom,
  RealtimeTicketDto,
  RegisterRequest,
  ReportDto,
  RoomDto,
  SearchQuery,
  SearchResultDto,
  UpdateMarkerCommand,
  UpdateProfileInput,
  UploadPurpose,
} from '@campus-map/shared';

export type RealtimeStatus = 'connecting' | 'online' | 'reconnecting' | 'offline';

export interface RealtimeHandlers {
  onEvent: (event: RealtimeEventMessage) => void;
  onStatus?: (status: RealtimeStatus) => void;
}

/** Демо-возможности, доступные только у mock-адаптера. */
export interface DemoApi {
  setRole(role: MeDto['role']): Promise<MeDto>;
  reset(): void;
}

/**
 * Единый фасад API Campus Map для веб-клиента.
 * Методы повторяют HTTP-контракт из @campus-map/shared (ROUTES, DTO, коды ошибок).
 */
export interface CampusApi {
  readonly session: {
    readonly isMock: boolean;
    restore(auth: AuthResult): void;
    getAuth(): AuthResult | null;
    clear(): void;
    /** Подписка на смену сессии, включая фоновую ротацию refresh-токена. */
    onAuthChange(listener: (auth: AuthResult | null) => void): () => void;
  };

  readonly auth: {
    register(input: RegisterRequest): Promise<AuthResult>;
    login(input: LoginRequest): Promise<AuthResult>;
    refresh(refreshToken: string): Promise<AuthResult>;
    logout(refreshToken: string): Promise<void>;
    changePassword(input: ChangePasswordRequest): Promise<void>;
  };

  readonly users: {
    me(): Promise<MeDto>;
    updateMe(patch: UpdateProfileInput): Promise<MeDto>;
    publicProfile(id: string): Promise<PublicProfileDto>;
  };

  readonly geo: {
    buildings(): Promise<BuildingDto[]>;
    floors(buildingId: string): Promise<FloorDto[]>;
    rooms(floorId: string): Promise<RoomDto[]>;
    pois(query?: PoiListQuery): Promise<Page<PoiDto>>;
    search(query: SearchQuery): Promise<Page<SearchResultDto>>;
  };

  readonly markers: {
    list(query?: ListMarkersParams): Promise<Page<MarkerDto>>;
    get(id: string): Promise<MarkerDto>;
    create(cmd: CreateMarkerCommand, idempotencyKey: string): Promise<MarkerDto>;
    update(id: string, cmd: UpdateMarkerCommand): Promise<MarkerDto>;
    remove(id: string): Promise<void>;
    like(id: string): Promise<MarkerLikeDto>;
    unlike(id: string): Promise<MarkerLikeDto>;
    resolve(id: string): Promise<MarkerDto>;
  };

  readonly comments: {
    list(markerId: string, query?: PaginationParams): Promise<Page<CommentDto>>;
    byId(commentId: string): Promise<CommentDto>;
    replies(commentId: string, query?: PaginationParams): Promise<Page<CommentDto>>;
    create(markerId: string, cmd: CreateCommentRequest): Promise<CommentDto>;
    remove(commentId: string): Promise<void>;
  };

  readonly reports: {
    create(cmd: CreateReportRequest): Promise<ReportDto>;
    queue(query?: ModerationQueueQuery): Promise<Page<ReportDto>>;
    get(id: string): Promise<ReportDto>;
  };

  readonly moderation: {
    apply(cmd: ApplyModerationActionRequest): Promise<ModerationActionDto>;
    history(query?: PaginationParams): Promise<Page<ModerationActionDto>>;
  };

  readonly notifications: {
    list(query?: NotificationListQuery): Promise<Page<NotificationDto>>;
    markRead(id: string): Promise<void>;
    markAllRead(): Promise<void>;
  };

  readonly uploads: {
    presign(input: PresignUploadRequest): Promise<PresignedUploadDto>;
    /** presign + PUT в S3 (в mock-режиме — имитация загрузки). */
    upload(file: File, purpose: UploadPurpose): Promise<{ storage_key: string }>;
  };

  readonly realtime: {
    getTicket(): Promise<RealtimeTicketDto>;
    connect(rooms: RealtimeRoom[], handlers: RealtimeHandlers): () => void;
  };

  readonly demo?: DemoApi;
}
