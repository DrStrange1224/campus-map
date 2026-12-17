import type { Timestamp, Uuid } from '../base';
import type {
  MarkerType,
  ModerationAction,
  ReportReason,
  ReportStatus,
  Role,
  SortOrder,
  UploadPurpose,
} from '../enums';
import type { LoginRequest, RegisterRequest, AuthResult, ChangePasswordRequest } from '../dto/auth';
import type {
  MeDto,
  PublicProfileDto,
  UpdateProfileInput,
  UserBriefDto,
} from '../dto/users';
import type { BuildingDto, FloorDto, PoiDto, RoomDto, SearchResultDto } from '../dto/geo';
import type { CreateMarkerCommand, MarkerDto, UpdateMarkerCommand } from '../dto/markers';
import type { CommentDto } from '../dto/comments';
import type { ModerationActionDto, ReportDto } from '../dto/moderation';
import type { NotificationDto } from '../dto/notifications';
import type { PresignedUploadDto } from '../dto/uploads';
import type { Page } from '../base';
import type { DomainEvent } from '../realtime/events';

/**
 * Сигнатуры сервисного слоя (lab2.md, «Сигнатуры сервисного слоя»).
 * Модули бэкенда общаются через эти интерфейсы; фронтенд использует их
 * как описание контракта для моков и типизированных клиентов.
 */

export interface RequestContext {
  request_id: string;
  ip: string;
  user_agent: string;
}

export interface Viewer {
  id: Uuid;
  role: Role;
  session_id: Uuid;
}

export interface PageQuery {
  cursor?: string;
  limit?: number;
}

export interface ListMarkersQuery extends PageQuery {
  bbox?: [number, number, number, number];
  near?: { lat: number; lon: number; radius_m: 100 | 300 | 1000 };
  types?: MarkerType[];
  from?: Timestamp;
  to?: Timestamp;
  author_id?: Uuid;
  sort?: SortOrder;
  include_hidden?: boolean;
  include_expired?: boolean;
}

export interface AuthService {
  register(input: RegisterRequest, ctx: RequestContext): Promise<AuthResult>;
  login(input: LoginRequest, ctx: RequestContext): Promise<AuthResult>;
  refresh(refreshToken: string): Promise<AuthResult>;
  logout(refreshToken: string): Promise<void>;
  changePassword(viewer: Viewer, input: ChangePasswordRequest): Promise<void>;
}

export interface UsersService {
  me(viewer: Viewer): Promise<MeDto>;
  updateMe(viewer: Viewer, patch: UpdateProfileInput): Promise<MeDto>;
  publicProfile(id: Uuid): Promise<PublicProfileDto>;
  changeRole(viewer: Viewer, id: Uuid, role: Role): Promise<UserBriefDto>;
}

export interface GeoService {
  buildings(): Promise<BuildingDto[]>;
  floors(buildingId: Uuid): Promise<FloorDto[]>;
  rooms(floorId: Uuid): Promise<RoomDto[]>;
  pois(
    query: { bbox?: string; building_id?: Uuid; floor_id?: Uuid; category?: string } & PageQuery,
  ): Promise<Page<PoiDto>>;
  search(q: string, limit: number): Promise<Page<SearchResultDto>>;
}

export interface UploadsService {
  presign(
    input: {
      purpose: UploadPurpose;
      content_type: string;
      size_bytes: number;
    },
    viewer: Viewer,
  ): Promise<PresignedUploadDto>;
}

export interface MarkersService {
  list(query: ListMarkersQuery, viewer: Viewer): Promise<Page<MarkerDto>>;
  get(id: Uuid, viewer: Viewer): Promise<MarkerDto>;
  create(cmd: CreateMarkerCommand, viewer: Viewer, idempotencyKey?: string): Promise<MarkerDto>;
  update(id: Uuid, cmd: UpdateMarkerCommand, viewer: Viewer): Promise<MarkerDto>;
  remove(id: Uuid, viewer: Viewer): Promise<void>;
  like(id: Uuid, viewer: Viewer): Promise<{ likes_count: number; liked_by_me: boolean }>;
  unlike(id: Uuid, viewer: Viewer): Promise<{ likes_count: number; liked_by_me: boolean }>;
  resolve(id: Uuid, viewer: Viewer): Promise<MarkerDto>;
}

export interface CommentsService {
  list(markerId: Uuid, query: PageQuery, viewer: Viewer): Promise<Page<CommentDto>>;
  get(commentId: Uuid, viewer: Viewer): Promise<CommentDto>;
  replies(commentId: Uuid, query: PageQuery, viewer: Viewer): Promise<Page<CommentDto>>;
  create(
    markerId: Uuid,
    cmd: { text: string; parent_id?: Uuid },
    viewer: Viewer,
  ): Promise<CommentDto>;
  remove(commentId: Uuid, viewer: Viewer): Promise<void>;
}

export interface ReportsService {
  create(
    cmd: { marker_id?: Uuid; comment_id?: Uuid; reason: ReportReason },
    viewer: Viewer,
  ): Promise<ReportDto>;
  queue(
    query: PageQuery & { status?: ReportStatus },
    viewer: Viewer,
  ): Promise<Page<ReportDto>>;
}

export interface ModerationService {
  apply(
    cmd: {
      report_id?: Uuid;
      target_type: 'marker' | 'comment' | 'user';
      target_id: Uuid;
      action: ModerationAction;
      reason: string;
    },
    viewer: Viewer,
  ): Promise<ModerationActionDto>;
  history(query: PageQuery, viewer: Viewer): Promise<Page<ModerationActionDto>>;
}

export interface NotificationsService {
  list(
    query: PageQuery & { unread_only?: boolean },
    viewer: Viewer,
  ): Promise<Page<NotificationDto>>;
  markRead(id: Uuid, viewer: Viewer): Promise<void>;
  markAllRead(viewer: Viewer): Promise<void>;
}

/** Минимальный транспортный интерфейс WebSocket-соединения для RealtimeGateway. */
export interface RealtimeSocket {
  readonly rooms: Set<string>;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  on(event: 'message' | 'close' | 'error', listener: (...args: unknown[]) => void): void;
}

export interface RealtimeGateway {
  issueTicket(viewer: Viewer): Promise<{ ticket: string; expires_in: number }>;
  publish(event: DomainEvent): Promise<void>;
  connect(ticket: string, socket: RealtimeSocket): Promise<void>;
}
