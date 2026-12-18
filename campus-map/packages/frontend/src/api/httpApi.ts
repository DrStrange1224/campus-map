import {
  API_BASE_URL,
  API_PREFIX,
  HEADERS,
  REALTIME_POLICY,
  REALTIME_URL,
  ROUTES,
  isProblemDetails,
  type ApiErrorCode,
  type ApplyModerationActionRequest,
  type AuthResult,
  type BuildingDto,
  type ChangePasswordRequest,
  type CommentDto,
  type CreateCommentRequest,
  type CreateMarkerCommand,
  type CreateReportRequest,
  type FloorDto,
  type ListMarkersParams,
  type LoginRequest,
  type MarkerDto,
  type MarkerLikeDto,
  type MeDto,
  type ModerationActionDto,
  type ModerationQueueQuery,
  type NotificationDto,
  type NotificationListQuery,
  type Page,
  type PaginationParams,
  type PoiDto,
  type PoiListQuery,
  type PresignedUploadDto,
  type PresignUploadRequest,
  type ProblemDetails,
  type PublicProfileDto,
  type RegisterRequest,
  type RealtimeEventMessage,
  type RealtimeRoom,
  type RealtimeTicketDto,
  type ReportDto,
  type RoomDto,
  type SearchQuery,
  type SearchResultDto,
  type UpdateMarkerCommand,
  type UpdateProfileInput,
  type UploadPurpose,
} from '@campus-map/shared';
import { ApiError, makeProblem, nextRequestId } from './errors';
import type { CampusApi, RealtimeHandlers } from './types';

type QueryValue = string | number | boolean | undefined | null;

function buildQuery(query?: object): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query as Record<string, QueryValue>)) {
    if (value === undefined || value === null || value === '') continue;
    params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

export interface HttpApiOptions {
  baseUrl?: string;
  realtimeUrl?: string;
  fetchImpl?: typeof fetch;
}

/**
 * HTTP-реализация CampusApi поверх контрактов @campus-map/shared.
 * Использует ROUTES, DTO и ProblemDetails; выбирается через VITE_USE_MOCK=false.
 */
export function createHttpCampusApi(options: HttpApiOptions = {}): CampusApi {
  const origin = (options.baseUrl ?? import.meta.env.VITE_API_BASE_URL ?? API_BASE_URL).replace(/\/$/, '');
  const base = origin.endsWith(API_PREFIX) ? origin : `${origin}${API_PREFIX}`;
  const realtimeBase = options.realtimeUrl ?? import.meta.env.VITE_REALTIME_URL ?? REALTIME_URL;
  const doFetch: typeof fetch = options.fetchImpl ?? ((...args) => fetch(...args));

  let currentAuth: AuthResult | null = null;
  let refreshPromise: Promise<AuthResult> | null = null;
  const authListeners = new Set<(auth: AuthResult | null) => void>();

  function setAuth(next: AuthResult | null): void {
    currentAuth = next;
    for (const listener of authListeners) {
      listener(next ? structuredClone(next) : null);
    }
  }

  async function parseError(response: Response): Promise<ApiError> {
    const retryAfterHeader = response.headers.get('Retry-After');
    const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : undefined;
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      // Тело не JSON — синтезируем ProblemDetails по HTTP-статусу.
    }
    if (isProblemDetails(body)) {
      return new ApiError(body, Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined);
    }
    const fallback: ApiErrorCode =
      response.status >= 500 ? 'INTERNAL_ERROR' : response.status === 401 ? 'TOKEN_INVALID' : 'BAD_REQUEST';
    return new ApiError(makeProblem(fallback), Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined);
  }

  interface RequestOptions {
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    query?: object;
    body?: unknown;
    auth?: boolean;
    idempotencyKey?: string;
  }

  async function rawRequest<T>(path: string, init: RequestOptions, token: string | null): Promise<T> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Request-Id': nextRequestId(),
    };
    if (init.body !== undefined) headers['Content-Type'] = 'application/json';
    if (init.idempotencyKey) headers[HEADERS.idempotencyKey] = init.idempotencyKey;
    if (token) headers[HEADERS.authorization] = `Bearer ${token}`;

    let response: Response;
    try {
      response = await doFetch(`${base}${path}${buildQuery(init.query)}`, {
        method: init.method,
        headers,
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      });
    } catch {
      throw new ApiError(makeProblem('INTERNAL_ERROR', { detail: 'Сервер недоступен' }));
    }
    if (!response.ok) throw await parseError(response);
    if (response.status === 204) return undefined as T;
    const text = await response.text();
    if (!text) return undefined as T;
    return JSON.parse(text) as T;
  }

  async function refreshSession(): Promise<AuthResult> {
    if (!currentAuth) throw new ApiError(makeProblem('TOKEN_INVALID'));
    if (!refreshPromise) {
      const refreshToken = currentAuth.refresh_token;
      refreshPromise = rawRequest<AuthResult>(ROUTES.auth.refresh, {
        method: 'POST',
        body: { refresh_token: refreshToken },
      }, null)
        .then((auth) => {
          setAuth(auth);
          return auth;
        })
        .finally(() => {
          refreshPromise = null;
        });
    }
    return refreshPromise;
  }

  async function request<T>(path: string, init: RequestOptions): Promise<T> {
    const needsAuth = init.auth !== false;
    if (needsAuth && !currentAuth) throw new ApiError(makeProblem('TOKEN_INVALID'));
    try {
      return await rawRequest<T>(path, init, needsAuth ? (currentAuth?.access_token ?? null) : null);
    } catch (error) {
      const retryable =
        error instanceof ApiError &&
        error.code === 'TOKEN_EXPIRED' &&
        needsAuth &&
        currentAuth !== null;
      if (!retryable) throw error;
      const refreshed = await refreshSession();
      return rawRequest<T>(path, init, refreshed.access_token);
    }
  }

  const session: CampusApi['session'] = {
    isMock: false,
    restore(auth) {
      setAuth(structuredClone(auth));
    },
    getAuth: () => (currentAuth ? structuredClone(currentAuth) : null),
    clear() {
      setAuth(null);
    },
    onAuthChange(listener) {
      authListeners.add(listener);
      return () => {
        authListeners.delete(listener);
      };
    },
  };

  const auth: CampusApi['auth'] = {
    async register(input: RegisterRequest) {
      const result = await request<AuthResult>(ROUTES.auth.register, {
        method: 'POST',
        body: input,
        auth: false,
      });
      setAuth(result);
      return result;
    },
    async login(input: LoginRequest) {
      const result = await request<AuthResult>(ROUTES.auth.login, {
        method: 'POST',
        body: input,
        auth: false,
      });
      setAuth(result);
      return result;
    },
    async refresh(refreshToken) {
      const result = await request<AuthResult>(ROUTES.auth.refresh, {
        method: 'POST',
        body: { refresh_token: refreshToken },
        auth: false,
      });
      setAuth(result);
      return result;
    },
    async logout(refreshToken) {
      await request<void>(ROUTES.auth.logout, {
        method: 'POST',
        body: { refresh_token: refreshToken },
      });
      setAuth(null);
    },
    changePassword: (input: ChangePasswordRequest) =>
      request<void>(ROUTES.users.changePassword, { method: 'POST', body: input }),
  };

  const users: CampusApi['users'] = {
    me: () => request<MeDto>(ROUTES.users.me, { method: 'GET' }),
    updateMe: (patch: UpdateProfileInput) =>
      request<MeDto>(ROUTES.users.me, { method: 'PATCH', body: patch }),
    publicProfile: (id) => request<PublicProfileDto>(ROUTES.users.byId(id), { method: 'GET' }),
  };

  const geo: CampusApi['geo'] = {
    buildings: () => request<BuildingDto[]>(ROUTES.geo.buildings, { method: 'GET' }),
    floors: (buildingId) =>
      request<FloorDto[]>(ROUTES.geo.floors(buildingId), { method: 'GET' }),
    rooms: (floorId) => request<RoomDto[]>(ROUTES.geo.rooms(floorId), { method: 'GET' }),
    pois: (query?: PoiListQuery) =>
      request<Page<PoiDto>>(ROUTES.geo.pois, { method: 'GET', query }),
    search: (query: SearchQuery) =>
      request<Page<SearchResultDto>>(ROUTES.geo.search, { method: 'GET', query }),
  };

  const markers: CampusApi['markers'] = {
    list: (query?: ListMarkersParams) =>
      request<Page<MarkerDto>>(ROUTES.markers.list, { method: 'GET', query }),
    get: (id) => request<MarkerDto>(ROUTES.markers.byId(id), { method: 'GET' }),
    create: (cmd: CreateMarkerCommand, idempotencyKey: string) =>
      request<MarkerDto>(ROUTES.markers.create, {
        method: 'POST',
        body: cmd,
        idempotencyKey,
      }),
    update: (id, cmd: UpdateMarkerCommand) =>
      request<MarkerDto>(ROUTES.markers.byId(id), { method: 'PATCH', body: cmd }),
    remove: (id) => request<void>(ROUTES.markers.byId(id), { method: 'DELETE' }),
    like: (id) => request<MarkerLikeDto>(ROUTES.markers.likes(id), { method: 'POST' }),
    unlike: (id) => request<MarkerLikeDto>(ROUTES.markers.likes(id), { method: 'DELETE' }),
    resolve: (id) => request<MarkerDto>(ROUTES.markers.resolve(id), { method: 'POST' }),
  };

  const comments: CampusApi['comments'] = {
    list: (markerId: string, query?: PaginationParams) =>
      request<Page<CommentDto>>(ROUTES.markers.comments(markerId), { method: 'GET', query }),
    byId: (commentId: string) =>
      request<CommentDto>(ROUTES.comments.byId(commentId), { method: 'GET' }),
    replies: (commentId: string, query?: PaginationParams) =>
      request<Page<CommentDto>>(ROUTES.comments.replies(commentId), { method: 'GET', query }),
    create: (markerId: string, cmd: CreateCommentRequest) =>
      request<CommentDto>(ROUTES.markers.comments(markerId), { method: 'POST', body: cmd }),
    remove: (commentId) => request<void>(ROUTES.comments.byId(commentId), { method: 'DELETE' }),
  };

  const reports: CampusApi['reports'] = {
    create: (cmd: CreateReportRequest) =>
      request<ReportDto>(ROUTES.reports.create, { method: 'POST', body: cmd }),
    queue: (query?: ModerationQueueQuery) =>
      request<Page<ReportDto>>(ROUTES.moderation.queue, { method: 'GET', query }),
    get: (id) => request<ReportDto>(ROUTES.moderation.reportById(id), { method: 'GET' }),
  };

  const moderation: CampusApi['moderation'] = {
    apply: (cmd: ApplyModerationActionRequest) =>
      request<ModerationActionDto>(ROUTES.moderation.actions, { method: 'POST', body: cmd }),
    history: (query?: PaginationParams) =>
      request<Page<ModerationActionDto>>(ROUTES.moderation.actions, { method: 'GET', query }),
  };

  const notifications: CampusApi['notifications'] = {
    list: (query?: NotificationListQuery) =>
      request<Page<NotificationDto>>(ROUTES.notifications.list, { method: 'GET', query }),
    markRead: (id) => request<void>(ROUTES.notifications.read(id), { method: 'POST' }),
    markAllRead: () => request<void>(ROUTES.notifications.readAll, { method: 'POST' }),
  };

  const uploads: CampusApi['uploads'] = {
    presign: (input: PresignUploadRequest) =>
      request<PresignedUploadDto>(ROUTES.uploads.presign, { method: 'POST', body: input }),
    async upload(file: File, purpose: UploadPurpose) {
      const presigned = await uploads.presign({
        purpose,
        content_type: file.type,
        size_bytes: file.size,
      });
      let response: Response;
      try {
        response = await doFetch(presigned.upload_url, {
          method: presigned.method,
          headers: { 'Content-Type': file.type },
          body: file,
        });
      } catch {
        throw new ApiError(makeProblem('PHOTO_NOT_UPLOADED', { detail: 'Хранилище недоступно' }));
      }
      if (!response.ok) {
        throw new ApiError(makeProblem('PHOTO_NOT_UPLOADED', { detail: 'Не удалось загрузить файл' }));
      }
      return { storage_key: presigned.storage_key };
    },
  };

  const realtime: CampusApi['realtime'] = {
    getTicket: () => request<RealtimeTicketDto>(ROUTES.realtime.ticket, { method: 'POST' }),
    connect(rooms: RealtimeRoom[], handlers: RealtimeHandlers) {
      let closed = false;
      let socket: WebSocket | null = null;
      let attempt = 0;
      let lastSeq = 0;
      let heartbeat: ReturnType<typeof setInterval> | null = null;
      let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

      const stopHeartbeat = () => {
        if (heartbeat) clearInterval(heartbeat);
        heartbeat = null;
      };

      const scheduleReconnect = () => {
        if (closed) return;
        handlers.onStatus?.('reconnecting');
        const delays = REALTIME_POLICY.reconnectBackoffMs;
        const base = delays[Math.min(attempt, delays.length - 1)] ?? 3000;
        const jitter = REALTIME_POLICY.reconnectJitter ? Math.random() * 250 : 0;
        attempt += 1;
        reconnectTimer = setTimeout(() => void open(), base + jitter);
      };

      const open = async () => {
        if (closed) return;
        handlers.onStatus?.(attempt === 0 ? 'connecting' : 'reconnecting');
        let ticket: RealtimeTicketDto;
        try {
          ticket = await realtime.getTicket();
        } catch {
          scheduleReconnect();
          return;
        }
        if (closed) return;
        const wsUrl = new URL(ticket.url || realtimeBase);
        wsUrl.searchParams.set('ticket', ticket.ticket);
        try {
          socket = new WebSocket(wsUrl.toString());
        } catch {
          scheduleReconnect();
          return;
        }
        socket.onopen = () => {
          attempt = 0;
          handlers.onStatus?.('online');
          socket?.send(JSON.stringify({ op: 'subscribe', rooms }));
          if (lastSeq > 0) {
            socket?.send(JSON.stringify({ op: 'resume', since_seq: lastSeq }));
          }
          stopHeartbeat();
          heartbeat = setInterval(() => {
            if (socket?.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ op: 'ping' }));
            }
          }, REALTIME_POLICY.heartbeatIntervalMs);
        };
        socket.onmessage = (event: MessageEvent<string>) => {
          try {
            const message = JSON.parse(event.data) as { op?: string; seq?: unknown };
            if (message.op === 'event') {
              if (typeof message.seq === 'number' && message.seq > lastSeq) {
                lastSeq = message.seq;
              }
              handlers.onEvent(message as RealtimeEventMessage);
            }
          } catch {
            // Игнорируем некорректные сообщения сервера.
          }
        };
        socket.onclose = () => {
          stopHeartbeat();
          socket = null;
          if (!closed) scheduleReconnect();
        };
        socket.onerror = () => {
          socket?.close();
        };
      };

      void open();

      return () => {
        closed = true;
        stopHeartbeat();
        if (reconnectTimer) clearTimeout(reconnectTimer);
        if (socket) {
          socket.onclose = null;
          socket.close();
        }
        handlers.onStatus?.('offline');
      };
    },
  };

  return { session, auth, users, geo, markers, comments, reports, moderation, notifications, uploads, realtime };
}

export type { ProblemDetails };
