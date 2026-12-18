import {
  AUTH_POLICY,
  COMMENT_LIMITS,
  MARKER_LIMITS,
  MARKER_RADIUS_OPTIONS,
  MARKER_TYPES,
  MODERATION_ACTIONS,
  MODERATION_POLICY,
  MODERATION_TARGET_TYPES,
  PAGINATION,
  PROFILE_LIMITS,
  REPORT_REASONS,
  REPORT_TARGET_TYPES,
  ROLES,
  SEARCH_POLICY,
  UPLOAD_PURPOSES,
  UPLOAD_RULES,
  getPasswordIssues,
  isValidUsername,
  markerRoom,
  normalizeUsername,
  userRoom,
} from '@campus-map/shared';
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
  MarkerType,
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
  ProblemFieldError,
  PublicProfileDto,
  RealtimeEventMessage,
  RealtimeEventType,
  RealtimeRoom,
  RealtimeTicketDto,
  RegisterRequest,
  ReportDto,
  ReportTargetType,
  RoomDto,
  SearchQuery,
  SearchResultDto,
  UpdateMarkerCommand,
  UpdateProfileInput,
  UploadPurpose,
  UserBriefDto,
} from '@campus-map/shared';
import { apiError } from './errors';
import type { CampusApi, RealtimeHandlers, RealtimeStatus } from './types';
import {
  CAMPUS_CENTER,
  MOCK_IDS,
  createSeed,
  toUserBrief,
  type MockMarkerRecord,
  type MockSeed,
  type MockUserRecord,
} from './mockData';
import { haversineMeters, parseBbox, parsePoint } from '../utils/geo';

function newId(): string {
  return globalThis.crypto.randomUUID();
}

function nowIso(): string {
  return new Date().toISOString();
}

function pageOf<T>(items: T[], query?: PaginationParams): Page<T> {
  const rawLimit = query?.limit ?? PAGINATION.defaultLimit;
  const limit = Math.min(
    PAGINATION.maxLimit,
    Math.max(PAGINATION.minLimit, Number.isFinite(rawLimit) ? Math.trunc(rawLimit) : PAGINATION.defaultLimit),
  );
  const cursorRaw = query?.cursor ? Number.parseInt(query.cursor, 10) : 0;
  const start = Number.isFinite(cursorRaw) && cursorRaw > 0 ? Math.trunc(cursorRaw) : 0;
  const itemsSlice = items.slice(start, start + limit);
  const next = start + limit < items.length ? String(start + limit) : null;
  return { items: itemsSlice, next_cursor: next };
}

function validationError(fields: ProblemFieldError[]): never {
  throw apiError('VALIDATION_ERROR', {
    detail: fields[0]?.message ?? 'Проверьте заполнение полей',
    fields,
  });
}

function field(fieldName: string, code: string, message: string): ProblemFieldError {
  return { field: fieldName, code, message };
}

function isValidPoint(value: unknown): value is { lat: number; lon: number } {
  if (typeof value !== 'object' || value === null) return false;
  const point = value as { lat?: unknown; lon?: unknown };
  return (
    typeof point.lat === 'number' &&
    typeof point.lon === 'number' &&
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lon) &&
    point.lat >= -90 &&
    point.lat <= 90 &&
    point.lon >= -180 &&
    point.lon <= 180
  );
}

function parseTime(value: string | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function markerTypeMeta(type: MarkerType): { label: string } {
  switch (type) {
    case 'event':
      return { label: 'Событие' };
    case 'question':
      return { label: 'Вопрос' };
    case 'incident':
      return { label: 'Происшествие' };
  }
  return { label: 'Объявление' };
}

export class MockCampusApi implements CampusApi {
  private seed: MockSeed = createSeed();
  private currentAuth: AuthResult | null = null;
  private accessTokens = new Set<string>();
  private refreshTokens = new Map<string, string>();
  private refreshToUser = new Map<string, string>();
  private idempotencyKeys = new Map<string, string>();
  private notificationOwners = new Map<string, string>();

  private seq = 0;
  private eventListeners = new Set<(message: RealtimeEventMessage) => void>();
  private realtimeTimers: ReturnType<typeof setTimeout>[] = [];
  private realtimeCommunityStarted = false;

  readonly session: CampusApi['session'];
  readonly auth: CampusApi['auth'];
  readonly users: CampusApi['users'];
  readonly geo: CampusApi['geo'];
  readonly markers: CampusApi['markers'];
  readonly comments: CampusApi['comments'];
  readonly reports: CampusApi['reports'];
  readonly moderation: CampusApi['moderation'];
  readonly notifications: CampusApi['notifications'];
  readonly uploads: CampusApi['uploads'];
  readonly realtime: CampusApi['realtime'];
  readonly demo: NonNullable<CampusApi['demo']>;

  constructor() {
    this.seed.notifications.forEach((n) => this.notificationOwners.set(n.id, MOCK_IDS.users.me));

    this.session = {
      isMock: true,
      restore: (auth) => this.restoreSession(auth),
      getAuth: () => (this.currentAuth ? structuredClone(this.currentAuth) : null),
      clear: () => this.clearSession(),
      onAuthChange: (listener) => {
        this.authListeners.add(listener);
        return () => {
          this.authListeners.delete(listener);
        };
      },
    };

    this.auth = {
      register: (input) => this.register(input),
      login: (input) => this.login(input),
      refresh: (refreshToken) => this.refresh(refreshToken),
      logout: (refreshToken) => this.logout(refreshToken),
      changePassword: (input) => this.changePassword(input),
    };

    this.users = {
      me: async () => structuredClone(this.requireViewer().user),
      updateMe: (patch) => this.updateMe(patch),
      publicProfile: (id) => this.publicProfile(id),
    };

    this.geo = {
      buildings: async () => structuredClone(this.seed.buildings),
      floors: async (buildingId) => structuredClone(this.floors(buildingId)),
      rooms: async (floorId) => structuredClone(this.rooms(floorId)),
      pois: (query) => this.pois(query),
      search: (query) => this.search(query),
    };

    this.markers = {
      list: (query) => this.listMarkers(query),
      get: (id) => this.getMarker(id),
      create: (cmd, key) => this.createMarker(cmd, key),
      update: (id, cmd) => this.updateMarker(id, cmd),
      remove: (id) => this.removeMarker(id),
      like: (id) => this.setLike(id, true),
      unlike: (id) => this.setLike(id, false),
      resolve: (id) => this.resolveMarker(id),
    };

    this.comments = {
      list: (markerId, query) => this.listComments(markerId, query),
      byId: (commentId) => this.getComment(commentId),
      replies: (commentId, query) => this.listReplies(commentId, query),
      create: (markerId, cmd) => this.createComment(markerId, cmd),
      remove: (commentId) => this.removeComment(commentId),
    };

    this.reports = {
      create: (cmd) => this.createReport(cmd),
      queue: (query) => this.moderationQueue(query),
      get: (id) => this.getReport(id),
    };

    this.moderation = {
      apply: (cmd) => this.applyModeration(cmd),
      history: (query) => this.moderationHistory(query),
    };

    this.notifications = {
      list: (query) => this.listNotifications(query),
      markRead: (id) => this.markNotificationRead(id),
      markAllRead: () => this.markAllNotificationsRead(),
    };

    this.uploads = {
      presign: (input) => this.presignUpload(input),
      upload: (file, purpose) => this.uploadFile(file, purpose),
    };

    this.realtime = {
      getTicket: () => this.issueRealtimeTicket(),
      connect: (rooms, handlers) => this.connectRealtime(rooms, handlers),
    };

    this.demo = {
      setRole: (role) => this.demoSetRole(role),
      reset: () => this.demoReset(),
    };
  }

  /* ---------------- Session helpers ---------------- */

  private readonly authListeners = new Set<(auth: AuthResult | null) => void>();

  private setCurrentAuth(auth: AuthResult | null): void {
    this.currentAuth = auth;
    for (const listener of this.authListeners) {
      listener(auth ? structuredClone(auth) : null);
    }
  }

  private restoreSession(auth: AuthResult): void {
    const userId = auth.user.id;
    if (!this.seed.users[userId]) {
      this.seed.users[userId] = {
        user: structuredClone(auth.user),
        password: 'demo1234',
        blocked: false,
        failedAttempts: 0,
        lockedUntil: null,
      };
      this.seed.usernames.set(auth.user.username, userId);
    }
    this.setCurrentAuth(structuredClone(auth));
    this.accessTokens.add(auth.access_token);
    this.refreshTokens.set(auth.refresh_token, userId);
    this.refreshToUser.set(auth.refresh_token, userId);
  }

  private clearSession(): void {
    if (this.currentAuth) {
      this.accessTokens.delete(this.currentAuth.access_token);
      this.refreshTokens.delete(this.currentAuth.refresh_token);
      this.refreshToUser.delete(this.currentAuth.refresh_token);
    }
    this.setCurrentAuth(null);
  }

  private requireViewer(): MockUserRecord {
    if (!this.currentAuth) throw apiError('TOKEN_INVALID');
    const record = this.seed.users[this.currentAuth.user.id];
    if (!record) {
      this.setCurrentAuth(null);
      throw apiError('TOKEN_INVALID');
    }
    return record;
  }

  private isModerator(viewer: MockUserRecord): boolean {
    return viewer.user.role === 'moderator' || viewer.user.role === 'admin';
  }

  private updateCurrentUser(updated: MeDto): void {
    const record = this.seed.users[updated.id];
    if (record) record.user = structuredClone(updated);
    if (this.currentAuth && this.currentAuth.user.id === updated.id) {
      this.setCurrentAuth({ ...this.currentAuth, user: structuredClone(updated) });
    }
  }

  private makeAuth(user: MeDto): AuthResult {
    const accessToken = `mock-access-${newId()}`;
    const refreshToken = `mock-refresh-${newId()}`;
    this.accessTokens.add(accessToken);
    this.refreshTokens.set(refreshToken, user.id);
    this.refreshToUser.set(refreshToken, user.id);
    const auth: AuthResult = {
      user: structuredClone(user),
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 900,
      refresh_token: refreshToken,
    };
    this.setCurrentAuth(auth);
    return structuredClone(auth);
  }

  /* ---------------- Auth ---------------- */

  private async register(input: RegisterRequest): Promise<AuthResult> {
    const username = normalizeUsername(String(input.username ?? '').trim());
    const errors: ProblemFieldError[] = [];
    if (!isValidUsername(username)) {
      errors.push(
        field(
          'username',
          'INVALID_FORMAT',
          'Username: 3–32 символа, латиница, цифры, точка, дефис или подчёркивание',
        ),
      );
    }
    const password = String(input.password ?? '');
    for (const issue of getPasswordIssues(password, username)) {
      if (issue === 'TOO_SHORT') {
        errors.push(field('password', 'TOO_SHORT', 'Пароль должен быть не короче 8 символов'));
      } else if (issue === 'TOO_LONG') {
        errors.push(field('password', 'TOO_LONG', 'Пароль должен быть не длиннее 72 символов'));
      } else if (issue === 'EQUALS_USERNAME') {
        errors.push(field('password', 'EQUALS_USERNAME', 'Пароль не должен совпадать с username'));
      }
    }
    const displayName = input.display_name?.trim() || username;
    if (
      displayName.length < PROFILE_LIMITS.displayNameMinLength ||
      displayName.length > PROFILE_LIMITS.displayNameMaxLength
    ) {
      errors.push(
        field(
          'display_name',
          'INVALID_LENGTH',
          `Имя: от ${PROFILE_LIMITS.displayNameMinLength} до ${PROFILE_LIMITS.displayNameMaxLength} символов`,
        ),
      );
    }
    if (errors.length) validationError(errors);
    if (this.seed.usernames.has(username)) {
      throw apiError('USERNAME_TAKEN', {
        detail: 'Этот username уже занят',
        fields: [field('username', 'TAKEN', 'Этот username уже занят')],
      });
    }

    const record: MockUserRecord = {
      user: {
        id: newId(),
        username,
        display_name: displayName,
        avatar_url: null,
        role: 'student',
        is_official: false,
        faculty: null,
        course: null,
        privacy_settings: {
          show_faculty: false,
          show_course: false,
          show_activity: false,
        },
        created_at: nowIso(),
      },
      password,
      blocked: false,
      failedAttempts: 0,
      lockedUntil: null,
    };
    this.seed.users[record.user.id] = record;
    this.seed.usernames.set(username, record.user.id);
    return this.makeAuth(record.user);
  }

  private async login(input: LoginRequest): Promise<AuthResult> {
    const username = normalizeUsername(String(input.username ?? '').trim());
    const password = String(input.password ?? '');
    const userId = this.seed.usernames.get(username);
    if (!userId) {
      throw apiError('INVALID_CREDENTIALS', { detail: 'Неверный username или пароль' });
    }
    const record = this.seed.users[userId]!;
    const now = Date.now();
    if (record.lockedUntil && record.lockedUntil > now) {
      const retryAfterSeconds = Math.ceil((record.lockedUntil - now) / 1000);
      const minutes = Math.ceil(retryAfterSeconds / 60);
      throw apiError('ACCOUNT_LOCKED', {
        detail: `Слишком много попыток входа. Повторите через ${minutes} мин.`,
        retryAfterSeconds,
      });
    }
    if (record.lockedUntil && record.lockedUntil <= now) {
      record.lockedUntil = null;
      record.failedAttempts = 0;
    }
    if (record.password !== password) {
      record.failedAttempts += 1;
      if (record.failedAttempts >= AUTH_POLICY.maxFailedLogins) {
        record.lockedUntil = now + AUTH_POLICY.lockDurationMinutes * 60_000;
        record.failedAttempts = 0;
        const retryAfterSeconds = AUTH_POLICY.lockDurationMinutes * 60;
        throw apiError('ACCOUNT_LOCKED', {
          detail: `Аккаунт заблокирован на ${AUTH_POLICY.lockDurationMinutes} мин. из-за неверных попыток входа`,
          retryAfterSeconds,
        });
      }
      throw apiError('INVALID_CREDENTIALS', { detail: 'Неверный username или пароль' });
    }
    record.failedAttempts = 0;
    record.lockedUntil = null;
    return this.makeAuth(record.user);
  }

  private async refresh(refreshToken: string): Promise<AuthResult> {
    const userId = this.refreshToUser.get(refreshToken);
    if (!userId) throw apiError('REFRESH_TOKEN_INVALID');
    const record = this.seed.users[userId];
    if (!record) throw apiError('REFRESH_TOKEN_INVALID');
    // Ротация: старый refresh-токен отзывается.
    this.refreshToUser.delete(refreshToken);
    this.refreshTokens.delete(refreshToken);
    return this.makeAuth(record.user);
  }

  private async logout(refreshToken: string): Promise<void> {
    const userId = this.refreshToUser.get(refreshToken);
    this.refreshToUser.delete(refreshToken);
    this.refreshTokens.delete(refreshToken);
    if (this.currentAuth && this.currentAuth.refresh_token === refreshToken) {
      this.accessTokens.delete(this.currentAuth.access_token);
      this.setCurrentAuth(null);
    } else if (userId && this.currentAuth?.user.id === userId) {
      this.setCurrentAuth(null);
    }
  }

  private async changePassword(input: ChangePasswordRequest): Promise<void> {
    const viewer = this.requireViewer();
    if (recordPassword(viewer) !== input.current_password) {
      throw apiError('INVALID_CREDENTIALS', {
        detail: 'Неверный текущий пароль',
        fields: [field('current_password', 'INVALID', 'Неверный текущий пароль')],
      });
    }
    const issues = getPasswordIssues(input.new_password, viewer.user.username);
    if (issues.length) {
      const messages: Record<string, string> = {
        TOO_SHORT: 'Пароль должен быть не короче 8 символов',
        TOO_LONG: 'Пароль должен быть не длиннее 72 символов',
        EQUALS_USERNAME: 'Пароль не должен совпадать с username',
      };
      throw apiError('WEAK_PASSWORD', {
        detail: messages[issues[0]!] ?? 'Слишком простой пароль',
        fields: [field('new_password', issues[0]!, messages[issues[0]!] ?? 'Слишком простой пароль')],
      });
    }
    viewer.password = input.new_password;
    const currentRefresh = this.currentAuth?.refresh_token;
    for (const [token, userId] of [...this.refreshToUser.entries()]) {
      if (userId === viewer.user.id && token !== currentRefresh) {
        this.refreshToUser.delete(token);
        this.refreshTokens.delete(token);
      }
    }
  }

  /* ---------------- Users ---------------- */

  private async updateMe(patch: UpdateProfileInput): Promise<MeDto> {
    const viewer = this.requireViewer();
    const next: MeDto = structuredClone(viewer.user);
    const errors: ProblemFieldError[] = [];
    if (patch.display_name !== undefined) {
      const name = patch.display_name.trim();
      if (
        name.length < PROFILE_LIMITS.displayNameMinLength ||
        name.length > PROFILE_LIMITS.displayNameMaxLength
      ) {
        errors.push(
          field(
            'display_name',
            'INVALID_LENGTH',
            `Имя: от ${PROFILE_LIMITS.displayNameMinLength} до ${PROFILE_LIMITS.displayNameMaxLength} символов`,
          ),
        );
      } else {
        next.display_name = name;
      }
    }
    if (patch.faculty !== undefined) {
      if (patch.faculty === null) next.faculty = null;
      else {
        const faculty = patch.faculty.trim();
        if (faculty.length > 100) errors.push(field('faculty', 'TOO_LONG', 'Не длиннее 100 символов'));
        else next.faculty = faculty || null;
      }
    }
    if (patch.course !== undefined) {
      if (patch.course === null) next.course = null;
      else if (!Number.isInteger(patch.course) || patch.course < 1 || patch.course > 6) {
        errors.push(field('course', 'OUT_OF_RANGE', 'Курс — от 1 до 6'));
      } else next.course = patch.course;
    }
    if (patch.avatar_url !== undefined) next.avatar_url = patch.avatar_url;
    if (patch.privacy_settings) {
      next.privacy_settings = { ...next.privacy_settings, ...patch.privacy_settings };
    }
    if (errors.length) validationError(errors);
    this.updateCurrentUser(next);
    return structuredClone(next);
  }

  private async publicProfile(id: string): Promise<PublicProfileDto> {
    this.requireViewer();
    const record = this.seed.users[id];
    if (!record) {
      throw apiError('BAD_REQUEST', { detail: 'Пользователь не найден' });
    }
    const user = record.user;
    const brief = toUserBrief(record);
    return {
      ...brief,
      faculty: user.privacy_settings.show_faculty ? user.faculty : null,
      course: user.privacy_settings.show_course ? user.course : null,
      last_seen_at: user.privacy_settings.show_activity ? nowIso() : null,
    };
  }

  private async demoSetRole(role: MeDto['role']): Promise<MeDto> {
    const viewer = this.requireViewer();
    if (!(ROLES as readonly string[]).includes(role)) {
      throw apiError('VALIDATION_ERROR', {
        detail: 'Неизвестная роль',
        fields: [field('role', 'INVALID', 'Неизвестная роль')],
      });
    }
    const updated: MeDto = {
      ...structuredClone(viewer.user),
      role,
      is_official: role === 'official',
    };
    this.updateCurrentUser(updated);
    return structuredClone(updated);
  }

  private demoReset(): void {
    this.clearRealtimeTimers();
    this.seed = createSeed();
    this.seed.notifications.forEach((n) => this.notificationOwners.set(n.id, MOCK_IDS.users.me));
    this.setCurrentAuth(null);
    this.accessTokens.clear();
    this.refreshTokens.clear();
    this.refreshToUser.clear();
    this.idempotencyKeys.clear();
    this.seq = 0;
    this.realtimeCommunityStarted = false;
  }

  /* ---------------- Geo ---------------- */

  private floors(buildingId: string): FloorDto[] {
    if (!this.seed.buildings.some((b) => b.id === buildingId)) {
      throw apiError('BAD_REQUEST', { detail: 'Корпус не найден' });
    }
    return this.seed.floors.filter((f) => f.building_id === buildingId).sort((a, b) => a.level - b.level);
  }

  private rooms(floorId: string): RoomDto[] {
    if (!this.seed.floors.some((f) => f.id === floorId)) {
      throw apiError('BAD_REQUEST', { detail: 'Этаж не найден' });
    }
    return this.seed.rooms.filter((r) => r.floor_id === floorId);
  }

  private async pois(query?: PoiListQuery): Promise<Page<PoiDto>> {
    this.requireViewer();
    let items = this.seed.pois;
    if (query?.building_id) items = items.filter((p) => p.building_id === query.building_id);
    if (query?.floor_id) items = items.filter((p) => p.floor_id === query.floor_id);
    if (query?.category) items = items.filter((p) => p.category === query.category);
    if (query?.bbox) {
      const bbox = parseBbox(query.bbox);
      if (!bbox) validationError([field('bbox', 'INVALID', 'bbox: minLat,minLon,maxLat,maxLon')]);
      items = items.filter(
        (p) =>
          p.location.lat >= bbox[0] &&
          p.location.lon >= bbox[1] &&
          p.location.lat <= bbox[2] &&
          p.location.lon <= bbox[3],
      );
    }
    const sorted = [...items].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    return pageOf(structuredClone(sorted), query);
  }

  private async search(query: SearchQuery): Promise<Page<SearchResultDto>> {
    this.requireViewer();
    const q = String(query.q ?? '').trim().toLowerCase();
    if (q.length < SEARCH_POLICY.minQueryLength) {
      validationError([
        field(
          'q',
          'TOO_SHORT',
          `Введите минимум ${SEARCH_POLICY.minQueryLength} символа для поиска`,
        ),
      ]);
    }
    const limit = Math.min(
      SEARCH_POLICY.maxResults,
      Math.max(1, Number.isFinite(query.limit) ? Math.trunc(query.limit ?? SEARCH_POLICY.maxResults) : SEARCH_POLICY.maxResults),
    );
    const matches = this.seed.searchIndex
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          (item.subtitle ?? '').toLowerCase().includes(q),
      )
      .sort((a, b) => {
        const aStarts = a.title.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.title.toLowerCase().startsWith(q) ? 0 : 1;
        return aStarts - bStarts || a.title.localeCompare(b.title, 'ru');
      })
      .slice(0, limit);
    return { items: structuredClone(matches), next_cursor: null };
  }

  /* ---------------- Markers ---------------- */

  private markerDto(record: MockMarkerRecord, viewer: MockUserRecord, near?: { lat: number; lon: number } | null): MarkerDto {
    const authorRecord = this.seed.users[record.authorId];
    const author: UserBriefDto = authorRecord
      ? toUserBrief(authorRecord)
      : {
          id: record.authorId,
          username: 'unknown',
          display_name: 'Пользователь',
          avatar_url: null,
          role: 'student',
          is_official: false,
        };
    const commentsCount = this.seed.comments.filter(
      (c) => c.marker_id === record.id && c.status === 'published',
    ).length;
    const now = Date.now();
    return {
      id: record.id,
      type: record.type,
      text: record.text,
      location: structuredClone(record.location),
      status: record.status,
      author,
      photos: structuredClone(record.photos),
      event_starts_at: record.event_starts_at,
      question_deadline: record.question_deadline,
      incident_is_dangerous: record.incident_is_dangerous,
      resolved_at: record.resolved_at,
      expires_at: record.expires_at,
      is_expired: Date.parse(record.expires_at) <= now,
      likes_count: record.baseLikes + record.likedBy.size,
      liked_by_me: record.likedBy.has(viewer.user.id),
      comments_count: commentsCount,
      distance_m: near ? haversineMeters(near, record.location) : null,
      created_at: record.created_at,
      updated_at: record.updated_at,
    };
  }

  private isRecordExpired(record: MockMarkerRecord): boolean {
    return Date.parse(record.expires_at) <= Date.now();
  }

  private canSeeMarker(record: MockMarkerRecord, viewer: MockUserRecord): boolean {
    if (record.status === 'deleted') return false;
    if (record.status === 'hidden') {
      return this.isModerator(viewer) || record.authorId === viewer.user.id;
    }
    return true;
  }

  private findMarkerOrThrow(id: string, viewer: MockUserRecord): MockMarkerRecord {
    const record = this.seed.markers.find((m) => m.id === id);
    if (!record || !this.canSeeMarker(record, viewer)) {
      throw apiError('MARKER_NOT_FOUND');
    }
    return record;
  }

  private async listMarkers(query: ListMarkersParams = {}): Promise<Page<MarkerDto>> {
    const viewer = this.requireViewer();
    const errors: ProblemFieldError[] = [];

    let near: { lat: number; lon: number } | null = null;
    if (query.near) {
      near = parsePoint(query.near);
      if (!near) errors.push(field('near', 'INVALID', 'near: lat,lon'));
    }
    let bbox: [number, number, number, number] | null = null;
    if (query.bbox) {
      bbox = parseBbox(query.bbox);
      if (!bbox) errors.push(field('bbox', 'INVALID', 'bbox: minLat,minLon,maxLat,maxLon'));
    }
    if (near && bbox) {
      errors.push(field('near', 'MUTUALLY_EXCLUSIVE', 'bbox и near взаимоисключающие'));
    }
    let radius = 300;
    if (query.radius !== undefined) {
      if (!(MARKER_RADIUS_OPTIONS as readonly number[]).includes(query.radius)) {
        errors.push(field('radius', 'INVALID', 'Радиус: 100, 300 или 1000 м'));
      } else {
        radius = query.radius;
      }
    }
    if (query.sort === 'distance' && !near) {
      errors.push(field('sort', 'INVALID', 'Сортировка distance требует near'));
    }
    let types: MarkerType[] | null = null;
    if (query.type) {
      const parts = query.type.split(',').map((t) => t.trim()).filter(Boolean);
      const invalid = parts.filter((t) => !(MARKER_TYPES as readonly string[]).includes(t));
      if (invalid.length || parts.length === 0) {
        errors.push(field('type', 'INVALID', 'Неизвестный тип метки'));
      } else {
        types = parts as MarkerType[];
      }
    }
    const fromMs = query.from !== undefined ? parseTime(query.from) : null;
    const toMs = query.to !== undefined ? parseTime(query.to) : null;
    if (query.from !== undefined && fromMs === null) {
      errors.push(field('from', 'INVALID', 'Некорректная дата from'));
    }
    if (query.to !== undefined && toMs === null) {
      errors.push(field('to', 'INVALID', 'Некорректная дата to'));
    }
    if (errors.length) validationError(errors);

    const includeHidden = Boolean(query.include_hidden) && this.isModerator(viewer);
    const includeExpired = Boolean(query.include_expired);
    const includeOwnHidden = Boolean(query.include_hidden);

    const rows: Array<{ record: MockMarkerRecord; dist: number | null }> = [];
    for (const record of this.seed.markers) {
      if (record.status === 'deleted') continue;
      if (record.status === 'hidden') {
        const allowed = this.isModerator(viewer) ? includeHidden : includeOwnHidden && record.authorId === viewer.user.id;
        if (!allowed) continue;
      }
      const expired = this.isRecordExpired(record);
      if (expired && !includeExpired) continue;
      if (types && !types.includes(record.type)) continue;
      if (query.author_id && record.authorId !== query.author_id) continue;
      const createdMs = Date.parse(record.created_at);
      if (fromMs !== null && createdMs < fromMs) continue;
      if (toMs !== null && createdMs > toMs) continue;
      if (bbox) {
        const { lat, lon } = record.location;
        if (lat < bbox[0] || lon < bbox[1] || lat > bbox[2] || lon > bbox[3]) continue;
      }
      let dist: number | null = null;
      if (near) {
        dist = haversineMeters(near, record.location);
        if (dist > radius) continue;
      }
      rows.push({ record, dist });
    }

    const resolvedRank = (record: MockMarkerRecord) => (record.resolved_at ? 1 : 0);
    const sort = query.sort ?? 'recent';
    rows.sort((a, b) => {
      if (sort === 'top') {
        const likesDiff =
          b.record.baseLikes + b.record.likedBy.size - (a.record.baseLikes + a.record.likedBy.size);
        if (likesDiff !== 0) return likesDiff;
        return resolvedRank(a.record) - resolvedRank(b.record);
      }
      if (sort === 'distance') {
        const diff = (a.dist ?? 0) - (b.dist ?? 0);
        if (diff !== 0) return diff;
        return resolvedRank(a.record) - resolvedRank(b.record);
      }
      const resolvedDiff = resolvedRank(a.record) - resolvedRank(b.record);
      if (resolvedDiff !== 0) return resolvedDiff;
      return Date.parse(b.record.created_at) - Date.parse(a.record.created_at);
    });

    const pageRows = pageOf(rows, query);
    return {
      items: pageRows.items.map(({ record, dist }) =>
        this.markerDto(record, viewer, dist !== null && near ? near : null),
      ),
      next_cursor: pageRows.next_cursor,
    };
  }

  private async getMarker(id: string): Promise<MarkerDto> {
    const viewer = this.requireViewer();
    const record = this.findMarkerOrThrow(id, viewer);
    return this.markerDto(record, viewer);
  }

  private validateMarkerCommand(
    cmd: CreateMarkerCommand | UpdateMarkerCommand,
    mode: 'create' | 'update',
    existingType?: MarkerType,
  ): ProblemFieldError[] {
    const errors: ProblemFieldError[] = [];
    const now = Date.now();

    if (mode === 'create') {
      const createCmd = cmd as CreateMarkerCommand;
      if (!createCmd.type || !(MARKER_TYPES as readonly string[]).includes(createCmd.type)) {
        errors.push(field('type', 'REQUIRED', 'Выберите тип метки'));
      }
    }

    if (mode === 'create' || cmd.text !== undefined) {
      const text = typeof cmd.text === 'string' ? cmd.text.trim() : '';
      if (text.length < MARKER_LIMITS.textMinLength) {
        errors.push(field('text', 'REQUIRED', 'Добавьте текст метки'));
      } else if (text.length > MARKER_LIMITS.textMaxLength) {
        errors.push(
          field('text', 'TOO_LONG', `Текст не длиннее ${MARKER_LIMITS.textMaxLength} символов`),
        );
      }
    }

    if (mode === 'create' || cmd.location !== undefined) {
      if (!isValidPoint(cmd.location)) {
        errors.push(field('location', 'REQUIRED', 'Укажите точку на карте'));
      }
    }

    if (cmd.photos !== undefined) {
      if (!Array.isArray(cmd.photos)) {
        errors.push(field('photos', 'INVALID', 'Некорректный список фото'));
      } else if (cmd.photos.length > MARKER_LIMITS.maxPhotos) {
        errors.push(
          field('photos', 'TOO_MANY', `Можно прикрепить не более ${MARKER_LIMITS.maxPhotos} фото`),
        );
      }
    }

    const type = mode === 'create' ? (cmd as CreateMarkerCommand).type : existingType;
    if (type === 'event' && (mode === 'create' || 'event_starts_at' in cmd)) {
      const startsAt = (cmd as CreateMarkerCommand).event_starts_at;
      const ms = parseTime(startsAt);
      if (!startsAt) {
        errors.push(field('event_starts_at', 'REQUIRED', 'Укажите дату и время события'));
      } else if (ms === null) {
        errors.push(field('event_starts_at', 'INVALID', 'Некорректная дата события'));
      } else if (ms <= now) {
        errors.push(field('event_starts_at', 'PAST_DATE', 'Дата события должна быть в будущем'));
      } else if (ms > now + MARKER_LIMITS.eventHorizonDays * 86_400_000) {
        errors.push(
          field(
            'event_starts_at',
            'OUT_OF_RANGE',
            'Дата события — не дальше чем через год',
          ),
        );
      }
    }
    if (type === 'question' && (mode === 'create' || 'question_deadline' in cmd)) {
      const deadline = (cmd as CreateMarkerCommand).question_deadline;
      const ms = parseTime(deadline);
      if (!deadline) {
        errors.push(field('question_deadline', 'REQUIRED', 'Укажите дедлайн ответа'));
      } else if (ms === null) {
        errors.push(field('question_deadline', 'INVALID', 'Некорректный дедлайн'));
      } else if (ms <= now) {
        errors.push(field('question_deadline', 'PAST_DATE', 'Дедлайн должен быть позже текущего времени'));
      } else if (ms > now + MARKER_LIMITS.questionHorizonDays * 86_400_000) {
        errors.push(field('question_deadline', 'OUT_OF_RANGE', 'Дедлайн — не дальше чем через 30 дней'));
      }
    }
    if (
      type === 'incident' &&
      (mode === 'create' || 'incident_is_dangerous' in cmd)
    ) {
      const dangerous = (cmd as CreateMarkerCommand).incident_is_dangerous;
      if (typeof dangerous !== 'boolean') {
        errors.push(field('incident_is_dangerous', 'REQUIRED', 'Отметьте, опасно ли это'));
      }
    }
    return errors;
  }

  private async createMarker(cmd: CreateMarkerCommand, idempotencyKey: string): Promise<MarkerDto> {
    const viewer = this.requireViewer();
    if (viewer.blocked) throw apiError('USER_BLOCKED');
    if (idempotencyKey) {
      const existingId = this.idempotencyKeys.get(idempotencyKey);
      if (existingId) {
        const existing = this.seed.markers.find((m) => m.id === existingId);
        if (existing) return this.markerDto(existing, viewer);
      }
    }
    const errors = this.validateMarkerCommand(cmd, 'create');
    if (errors.length) validationError(errors);

    const now = Date.now();
    const created = new Date(now).toISOString();
    let expiresAt: string;
    if (cmd.type === 'event' && cmd.event_starts_at) {
      expiresAt = new Date(Date.parse(cmd.event_starts_at) + 86_400_000).toISOString();
    } else if (cmd.type === 'question' && cmd.question_deadline) {
      expiresAt = new Date(Date.parse(cmd.question_deadline) + 86_400_000).toISOString();
    } else {
      expiresAt = new Date(now + 7 * 86_400_000).toISOString();
    }

    const record: MockMarkerRecord = {
      id: newId(),
      type: cmd.type,
      text: cmd.text.trim(),
      location: { lat: cmd.location.lat, lon: cmd.location.lon },
      status: 'published',
      authorId: viewer.user.id,
      photos: (cmd.photos ?? []).map((photo, index) => ({
        id: newId(),
        url: `mock://photo/${photo.storage_key}`,
        sort_order: photo.sort_order ?? index,
      })),
      event_starts_at: cmd.type === 'event' ? (cmd.event_starts_at ?? null) : null,
      question_deadline: cmd.type === 'question' ? (cmd.question_deadline ?? null) : null,
      incident_is_dangerous: cmd.type === 'incident' ? (cmd.incident_is_dangerous ?? null) : null,
      resolved_at: null,
      expires_at: expiresAt,
      created_at: created,
      updated_at: created,
      baseLikes: 0,
      likedBy: new Set(),
    };
    this.seed.markers.unshift(record);
    if (idempotencyKey) this.idempotencyKeys.set(idempotencyKey, record.id);
    const dto = this.markerDto(record, viewer);
    this.emitRealtime('marker.created', dto, ['map:global']);
    return dto;
  }

  private async updateMarker(id: string, cmd: UpdateMarkerCommand): Promise<MarkerDto> {
    const viewer = this.requireViewer();
    if (viewer.blocked) throw apiError('USER_BLOCKED');
    const record = this.findMarkerOrThrow(id, viewer);
    if (record.authorId !== viewer.user.id) {
      throw apiError('FORBIDDEN_ROLE', { detail: 'Редактировать метку может только автор' });
    }
    if (this.isRecordExpired(record)) throw apiError('MARKER_EXPIRED');
    const errors = this.validateMarkerCommand(cmd, 'update', record.type);
    if (errors.length) validationError(errors);
    const changedFields: string[] = [];
    if (cmd.text !== undefined) {
      record.text = cmd.text.trim();
      changedFields.push('text');
    }
    if (cmd.location !== undefined) {
      record.location = { lat: cmd.location.lat, lon: cmd.location.lon };
      changedFields.push('location');
    }
    if (cmd.photos !== undefined) {
      record.photos = cmd.photos.map((photo, index) => ({
        id: newId(),
        url: `mock://photo/${photo.storage_key}`,
        sort_order: photo.sort_order ?? index,
      }));
      changedFields.push('photos');
    }
    if (cmd.event_starts_at !== undefined && record.type === 'event') {
      record.event_starts_at = cmd.event_starts_at;
      changedFields.push('event_starts_at');
    }
    if (cmd.question_deadline !== undefined && record.type === 'question') {
      record.question_deadline = cmd.question_deadline;
      changedFields.push('question_deadline');
    }
    if (cmd.incident_is_dangerous !== undefined && record.type === 'incident') {
      record.incident_is_dangerous = cmd.incident_is_dangerous;
      changedFields.push('incident_is_dangerous');
    }
    record.updated_at = nowIso();
    const dto = this.markerDto(record, viewer);
    this.emitRealtime('marker.updated', { marker: dto, changed_fields: changedFields }, [
      'map:global',
      markerRoom(record.id),
    ]);
    return dto;
  }

  private async removeMarker(id: string): Promise<void> {
    const viewer = this.requireViewer();
    const record = this.seed.markers.find((m) => m.id === id);
    if (!record || record.status === 'deleted') throw apiError('MARKER_NOT_FOUND');
    if (record.authorId !== viewer.user.id && !this.isModerator(viewer)) {
      throw apiError('FORBIDDEN_ROLE', { detail: 'Удалить метку может автор или модератор' });
    }
    record.status = 'deleted';
    record.updated_at = nowIso();
    this.emitRealtime('marker.hidden', { marker_id: record.id, reason: 'moderation' }, [
      'map:global',
      markerRoom(record.id),
    ]);
  }

  private async setLike(id: string, liked: boolean): Promise<MarkerLikeDto> {
    const viewer = this.requireViewer();
    if (viewer.blocked) throw apiError('USER_BLOCKED');
    const record = this.findMarkerOrThrow(id, viewer);
    if (this.isRecordExpired(record)) throw apiError('MARKER_EXPIRED');
    if (record.status !== 'published') throw apiError('MARKER_NOT_FOUND');
    if (liked) record.likedBy.add(viewer.user.id);
    else record.likedBy.delete(viewer.user.id);
    const likesCount = record.baseLikes + record.likedBy.size;
    this.emitRealtime(
      'marker.likes_updated',
      { marker_id: record.id, likes_count: likesCount },
      [markerRoom(record.id)],
    );
    return { likes_count: likesCount, liked_by_me: record.likedBy.has(viewer.user.id) };
  }

  private async resolveMarker(id: string): Promise<MarkerDto> {
    const viewer = this.requireViewer();
    if (viewer.blocked) throw apiError('USER_BLOCKED');
    const record = this.findMarkerOrThrow(id, viewer);
    if (record.type !== 'question') {
      validationError([field('type', 'INVALID', 'Закрыть как решённый можно только вопрос')]);
    }
    if (record.authorId !== viewer.user.id && !this.isModerator(viewer)) {
      throw apiError('FORBIDDEN_ROLE', {
        detail: 'Отметить вопрос решённым может автор вопроса или модератор',
      });
    }
    if (this.isRecordExpired(record)) throw apiError('MARKER_EXPIRED');
    if (!record.resolved_at) {
      record.resolved_at = nowIso();
      record.updated_at = record.resolved_at;
      this.emitRealtime('marker.resolved', { marker_id: record.id, resolved_at: record.resolved_at }, [
        'map:global',
        markerRoom(record.id),
      ]);
    }
    return this.markerDto(record, viewer);
  }

  /* ---------------- Comments ---------------- */

  private countReplies(commentId: string): number {
    return this.seed.comments.filter(
      (c) => c.parent_id === commentId && c.status === 'published',
    ).length;
  }

  private commentDto(comment: CommentDto): CommentDto {
    return {
      ...structuredClone(comment),
      replies_count: this.countReplies(comment.id),
    };
  }

  private async listComments(markerId: string, query?: PaginationParams): Promise<Page<CommentDto>> {
    const viewer = this.requireViewer();
    this.findMarkerOrThrow(markerId, viewer);
    const roots = this.seed.comments
      .filter((c) => c.marker_id === markerId && c.parent_id === null && c.status === 'published')
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
      .map((c) => this.commentDto(c));
    return pageOf(roots, query);
  }

  private async getComment(commentId: string): Promise<CommentDto> {
    const viewer = this.requireViewer();
    const comment = this.seed.comments.find((c) => c.id === commentId);
    if (!comment || comment.status === 'deleted') throw apiError('COMMENT_NOT_FOUND');
    this.findMarkerOrThrow(comment.marker_id, viewer);
    return this.commentDto(comment);
  }

  private async listReplies(commentId: string, query?: PaginationParams): Promise<Page<CommentDto>> {
    const viewer = this.requireViewer();
    const parent = this.seed.comments.find((c) => c.id === commentId);
    if (!parent) throw apiError('COMMENT_NOT_FOUND');
    this.findMarkerOrThrow(parent.marker_id, viewer);
    const replies = this.seed.comments
      .filter((c) => c.parent_id === commentId && c.status === 'published')
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
      .map((c) => this.commentDto(c));
    return pageOf(replies, query);
  }

  private parseMentions(text: string): UserBriefDto[] {
    const usernames = new Set<string>();
    const regex = /@([a-zA-Z0-9._-]+)/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const username = normalizeUsername(match[1]!);
      usernames.add(username);
      if (usernames.size >= COMMENT_LIMITS.maxMentions) break;
    }
    const result: UserBriefDto[] = [];
    for (const username of usernames) {
      const userId = this.seed.usernames.get(username);
      const record = userId ? this.seed.users[userId] : undefined;
      if (record) result.push(toUserBrief(record));
    }
    return result;
  }

  private addNotification(
    ownerId: string,
    input: Omit<NotificationDto, 'id' | 'is_read' | 'created_at'>,
  ): NotificationDto {
    const notification: NotificationDto = {
      ...input,
      id: newId(),
      is_read: false,
      created_at: nowIso(),
    };
    this.seed.notifications.unshift(notification);
    this.notificationOwners.set(notification.id, ownerId);
    this.emitRealtime('notification.mention', structuredClone(notification), [userRoom(ownerId)]);
    return notification;
  }

  private async createComment(markerId: string, cmd: CreateCommentRequest): Promise<CommentDto> {
    const viewer = this.requireViewer();
    if (viewer.blocked) throw apiError('USER_BLOCKED');
    const marker = this.findMarkerOrThrow(markerId, viewer);
    if (this.isRecordExpired(marker)) throw apiError('MARKER_EXPIRED');
    if (marker.status !== 'published') throw apiError('MARKER_NOT_FOUND');

    const text = String(cmd.text ?? '').trim();
    if (text.length < COMMENT_LIMITS.textMinLength) {
      validationError([field('text', 'REQUIRED', 'Введите текст комментария')]);
    }
    if (text.length > COMMENT_LIMITS.textMaxLength) {
      validationError([
        field('text', 'TOO_LONG', `Комментарий не длиннее ${COMMENT_LIMITS.textMaxLength} символов`),
      ]);
    }

    let parent: CommentDto | null = null;
    if (cmd.parent_id) {
      const candidate = this.seed.comments.find((c) => c.id === cmd.parent_id);
      if (!candidate || candidate.marker_id !== markerId || candidate.status !== 'published') {
        throw apiError('PARENT_MARKER_MISMATCH', {
          detail: 'Родительский комментарий относится к другой метке или недоступен',
        });
      }
      parent = candidate;
    }

    const mentions = this.parseMentions(text);
    const comment: CommentDto = {
      id: newId(),
      marker_id: markerId,
      parent_id: parent?.id ?? null,
      author: toUserBrief(viewer),
      text,
      status: 'published',
      mentions,
      replies_count: 0,
      created_at: nowIso(),
    };
    this.seed.comments.push(comment);
    if (parent) parent.replies_count += 1;

    for (const mentioned of mentions) {
      if (mentioned.id === viewer.user.id) continue;
      this.addNotification(mentioned.id, {
        type: 'mention',
        actor: toUserBrief(viewer),
        marker_id: markerId,
        comment_id: comment.id,
      });
    }
    const targetAuthorId = parent ? parent.author.id : marker.authorId;
    if (targetAuthorId !== viewer.user.id) {
      this.addNotification(targetAuthorId, {
        type: 'reply',
        actor: toUserBrief(viewer),
        marker_id: markerId,
        comment_id: comment.id,
      });
    }

    const dto = this.commentDto(comment);
    this.emitRealtime('comment.created', dto, [markerRoom(markerId)]);
    return dto;
  }

  private async removeComment(commentId: string): Promise<void> {
    const viewer = this.requireViewer();
    const comment = this.seed.comments.find((c) => c.id === commentId);
    if (!comment || comment.status === 'deleted') throw apiError('COMMENT_NOT_FOUND');
    if (comment.author.id !== viewer.user.id && !this.isModerator(viewer)) {
      throw apiError('FORBIDDEN_ROLE', {
        detail: 'Удалить комментарий может автор или модератор',
      });
    }
    // Мягкое удаление: дочерние комментарии сохраняются, но скрываются вместе с родителем.
    comment.status = 'deleted';
    this.emitRealtime(
      'comment.hidden',
      { comment_id: comment.id, marker_id: comment.marker_id },
      [markerRoom(comment.marker_id)],
    );
  }

  /* ---------------- Reports & moderation ---------------- */

  private async createReport(cmd: CreateReportRequest): Promise<ReportDto> {
    const viewer = this.requireViewer();
    const hasMarker = Boolean(cmd.marker_id);
    const hasComment = Boolean(cmd.comment_id);
    if (hasMarker === hasComment) {
      throw apiError('BAD_REQUEST', {
        detail: 'Укажите ровно одну цель жалобы: marker_id или comment_id',
      });
    }
    if (!(REPORT_REASONS as readonly string[]).includes(cmd.reason)) {
      validationError([field('reason', 'REQUIRED', 'Выберите причину жалобы')]);
    }
    let targetType: ReportTargetType;
    let targetId: string;
    let preview: string;
    let targetMarker: MockMarkerRecord | null = null;
    let targetComment: CommentDto | null = null;

    if (cmd.marker_id) {
      const marker = this.seed.markers.find((m) => m.id === cmd.marker_id);
      if (!marker || !this.canSeeMarker(marker, viewer)) throw apiError('MARKER_NOT_FOUND');
      targetType = 'marker';
      targetId = marker.id;
      preview = marker.text;
      targetMarker = marker;
    } else {
      const comment = this.seed.comments.find((c) => c.id === cmd.comment_id);
      if (!comment || comment.status !== 'published') throw apiError('COMMENT_NOT_FOUND');
      this.findMarkerOrThrow(comment.marker_id, viewer);
      targetType = 'comment';
      targetId = comment.id;
      preview = comment.text;
      targetComment = comment;
    }

    const duplicate = this.seed.reports.some(
      (r) =>
        r.status === 'pending' &&
        r.reporter.id === viewer.user.id &&
        r.target.type === targetType &&
        r.target.id === targetId,
    );
    if (duplicate) {
      throw apiError('ALREADY_REPORTED', {
        detail: 'Вы уже жаловались на этот объект — жалоба на рассмотрении',
      });
    }

    const report: ReportDto = {
      id: newId(),
      reporter: toUserBrief(viewer),
      target: { type: targetType, id: targetId, preview },
      reason: cmd.reason,
      status: 'pending',
      created_at: nowIso(),
    };
    this.seed.reports.unshift(report);

    const pendingCount = this.seed.reports.filter(
      (r) => r.status === 'pending' && r.target.type === targetType && r.target.id === targetId,
    ).length;
    if (pendingCount >= MODERATION_POLICY.autoHideReportThreshold) {
      if (targetMarker && targetMarker.status === 'published') {
        targetMarker.status = 'hidden';
        targetMarker.updated_at = nowIso();
        this.emitRealtime(
          'marker.hidden',
          { marker_id: targetMarker.id, reason: 'auto_reports' },
          ['map:global', markerRoom(targetMarker.id)],
        );
      }
      if (targetComment && targetComment.status === 'published') {
        targetComment.status = 'hidden';
        this.emitRealtime(
          'comment.hidden',
          { comment_id: targetComment.id, marker_id: targetComment.marker_id },
          [markerRoom(targetComment.marker_id)],
        );
      }
    }
    return structuredClone(report);
  }

  private requireModerator(): MockUserRecord {
    const viewer = this.requireViewer();
    if (!this.isModerator(viewer)) {
      throw apiError('FORBIDDEN_ROLE', { detail: 'Доступно только модератору' });
    }
    return viewer;
  }

  private async moderationQueue(query: ModerationQueueQuery = {}): Promise<Page<ReportDto>> {
    this.requireModerator();
    const status = query.status ?? 'pending';
    const items = this.seed.reports
      .filter((r) => r.status === status)
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
      .map((r) => structuredClone(r));
    return pageOf(items, query);
  }

  private async getReport(id: string): Promise<ReportDto> {
    this.requireModerator();
    const report = this.seed.reports.find((r) => r.id === id);
    if (!report) throw apiError('BAD_REQUEST', { detail: 'Жалоба не найдена' });
    return structuredClone(report);
  }

  private async applyModeration(cmd: ApplyModerationActionRequest): Promise<ModerationActionDto> {
    const moderator = this.requireModerator();
    const errors: ProblemFieldError[] = [];
    if (!(MODERATION_ACTIONS as readonly string[]).includes(cmd.action)) {
      errors.push(field('action', 'INVALID', 'Неизвестное действие модерации'));
    }
    if (!(MODERATION_TARGET_TYPES as readonly string[]).includes(cmd.target_type)) {
      errors.push(field('target_type', 'INVALID', 'Неизвестный тип цели'));
    }
    if (!cmd.reason || !cmd.reason.trim()) {
      errors.push(field('reason', 'REQUIRED', 'Укажите причину для аудит-лога'));
    }
    if (errors.length) validationError(errors);

    let targetAuthorId: string | null = null;
    if (cmd.target_type === 'marker') {
      const marker = this.seed.markers.find((m) => m.id === cmd.target_id);
      if (!marker) throw apiError('MARKER_NOT_FOUND');
      targetAuthorId = marker.authorId;
      if (cmd.action === 'hide') {
        marker.status = 'hidden';
        marker.updated_at = nowIso();
        this.emitRealtime('marker.hidden', { marker_id: marker.id, reason: 'moderation' }, [
          'map:global',
          markerRoom(marker.id),
        ]);
      } else if (cmd.action === 'delete') {
        marker.status = 'deleted';
        marker.updated_at = nowIso();
        this.emitRealtime('marker.hidden', { marker_id: marker.id, reason: 'moderation' }, [
          'map:global',
          markerRoom(marker.id),
        ]);
      }
    } else if (cmd.target_type === 'comment') {
      const comment = this.seed.comments.find((c) => c.id === cmd.target_id);
      if (!comment) throw apiError('COMMENT_NOT_FOUND');
      targetAuthorId = comment.author.id;
      if (cmd.action === 'hide' || cmd.action === 'delete') {
        comment.status = cmd.action === 'hide' ? 'hidden' : 'deleted';
        this.emitRealtime(
          'comment.hidden',
          { comment_id: comment.id, marker_id: comment.marker_id },
          [markerRoom(comment.marker_id)],
        );
      }
    } else {
      const user = this.seed.users[cmd.target_id];
      if (!user) throw apiError('BAD_REQUEST', { detail: 'Пользователь не найден' });
      targetAuthorId = user.user.id;
      if (cmd.action === 'block') {
        user.blocked = true;
        this.emitRealtime('user.blocked', { user_id: user.user.id }, [userRoom(user.user.id)]);
      } else if (cmd.action === 'unblock') {
        user.blocked = false;
      }
    }

    if (cmd.target_type === 'user') {
      if (cmd.action === 'hide' || cmd.action === 'delete' || cmd.action === 'approve') {
        // Для пользователя допустимы только block/unblock; остальные действия не меняют профиль.
      }
      if (cmd.action === 'block' && targetAuthorId) {
        const user = this.seed.users[targetAuthorId];
        if (user) {
          user.blocked = true;
          this.emitRealtime('user.blocked', { user_id: user.user.id }, [userRoom(user.user.id)]);
        }
      }
    }

    if (cmd.report_id) {
      const report = this.seed.reports.find((r) => r.id === cmd.report_id);
      if (report && report.status === 'pending') {
        report.status = cmd.action === 'approve' ? 'rejected' : 'resolved';
      }
    }

    const action: ModerationActionDto = {
      id: newId(),
      moderator: toUserBrief(moderator),
      report_id: cmd.report_id ?? null,
      target_type: cmd.target_type,
      target_id: cmd.target_id,
      action: cmd.action,
      reason: cmd.reason.trim(),
      created_at: nowIso(),
    };
    this.seed.moderationActions.unshift(action);
    return structuredClone(action);
  }

  private async moderationHistory(query?: PaginationParams): Promise<Page<ModerationActionDto>> {
    this.requireModerator();
    const items = this.seed.moderationActions
      .slice()
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
      .map((a) => structuredClone(a));
    return pageOf(items, query);
  }

  /* ---------------- Notifications ---------------- */

  private async listNotifications(query: NotificationListQuery = {}): Promise<Page<NotificationDto>> {
    const viewer = this.requireViewer();
    let items = this.seed.notifications.filter(
      (n) => this.notificationOwners.get(n.id) === viewer.user.id,
    );
    if (query.unread_only) items = items.filter((n) => !n.is_read);
    items = items
      .slice()
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
      .map((n) => structuredClone(n));
    return pageOf(items, query);
  }

  private async markNotificationRead(id: string): Promise<void> {
    const viewer = this.requireViewer();
    const notification = this.seed.notifications.find(
      (n) => n.id === id && this.notificationOwners.get(n.id) === viewer.user.id,
    );
    if (notification) notification.is_read = true;
  }

  private async markAllNotificationsRead(): Promise<void> {
    const viewer = this.requireViewer();
    for (const notification of this.seed.notifications) {
      if (this.notificationOwners.get(notification.id) === viewer.user.id) {
        notification.is_read = true;
      }
    }
  }

  /* ---------------- Uploads ---------------- */

  private validateUpload(
    purpose: UploadPurpose,
    contentType: string,
    sizeBytes: number,
  ): ProblemFieldError[] {
    const errors: ProblemFieldError[] = [];
    if (!(UPLOAD_PURPOSES as readonly string[]).includes(purpose)) {
      errors.push(field('purpose', 'INVALID', 'Неизвестное назначение загрузки'));
      return errors;
    }
    const rule = UPLOAD_RULES[purpose];
    if (!rule.contentTypes.includes(contentType)) {
      errors.push(
        field(
          'content_type',
          'UNSUPPORTED_TYPE',
          `Допустимые форматы: ${rule.contentTypes.join(', ')}`,
        ),
      );
    }
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > rule.maxBytes) {
      errors.push(
        field(
          'size_bytes',
          'TOO_LARGE',
          `Размер файла — до ${Math.round(rule.maxBytes / (1024 * 1024))} МБ`,
        ),
      );
    }
    return errors;
  }

  private async presignUpload(input: PresignUploadRequest): Promise<PresignedUploadDto> {
    this.requireViewer();
    const errors = this.validateUpload(input.purpose, input.content_type, input.size_bytes);
    if (errors.length) validationError(errors);
    const ext =
      input.content_type === 'image/png'
        ? 'png'
        : input.content_type === 'image/webp'
          ? 'webp'
          : input.content_type === 'image/svg+xml'
            ? 'svg'
            : input.content_type === 'application/pdf'
              ? 'pdf'
              : 'jpg';
    const key = `${input.purpose}/${new Date().toISOString().slice(0, 10)}/${newId()}.${ext}`;
    const rule = UPLOAD_RULES[input.purpose];
    return {
      upload_url: `https://mock-s3.campus-map.local/upload/${key}`,
      method: 'PUT',
      storage_key: key,
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
      max_size_bytes: rule.maxBytes,
    };
  }

  private async uploadFile(file: File, purpose: UploadPurpose): Promise<{ storage_key: string }> {
    this.requireViewer();
    const errors = this.validateUpload(purpose, file.type, file.size);
    if (errors.length) validationError(errors);
    const presigned = await this.presignUpload({
      purpose,
      content_type: file.type,
      size_bytes: file.size,
    });
    return { storage_key: presigned.storage_key };
  }

  /* ---------------- Realtime (mock) ---------------- */

  private async issueRealtimeTicket(): Promise<RealtimeTicketDto> {
    this.requireViewer();
    return {
      ticket: `mock-ticket-${newId()}`,
      expires_in: 60,
      url: 'wss://mock.campus-map.local/ws',
    };
  }

  private emitRealtime<T extends RealtimeEventType>(
    type: T,
    payload: RealtimeEventMessage<T>['payload'],
    rooms: RealtimeRoom[],
  ): void {
    this.seq += 1;
    const message: RealtimeEventMessage = {
      op: 'event',
      id: `evt_${this.seq}`,
      seq: this.seq,
      type,
      ts: nowIso(),
      payload: payload as RealtimeEventMessage['payload'],
    };
    for (const listener of this.eventListeners) {
      try {
        listener(structuredClone(message));
      } catch {
        // Ошибка одного подписчика не должна ломать остальных.
      }
    }
    void rooms;
  }

  private clearRealtimeTimers(): void {
    for (const timer of this.realtimeTimers) clearTimeout(timer);
    this.realtimeTimers = [];
  }

  private scheduleMockRealtime(rooms: RealtimeRoom[]): void {
    if (!this.realtimeCommunityStarted) {
      this.realtimeCommunityStarted = true;
      const isSubscribed = (room: RealtimeRoom) => rooms.includes(room);

      // Через ~9 секунд после подключения появляется новая метка (FR-12).
      this.realtimeTimers.push(
        setTimeout(() => {
          if (!isSubscribed('map:global') || this.eventListeners.size === 0) return;
          const anna = this.seed.users[MOCK_IDS.users.anna];
          if (!anna) return;
          const record: MockMarkerRecord = {
            id: newId(),
            type: 'announcement',
            text: 'Кофе-поинт у корпуса Б снова работает',
            location: { lat: 55.9329, lon: 37.7922 },
            status: 'published',
            authorId: anna.user.id,
            photos: [],
            event_starts_at: null,
            question_deadline: null,
            incident_is_dangerous: null,
            resolved_at: null,
            expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
            created_at: nowIso(),
            updated_at: nowIso(),
            baseLikes: 0,
            likedBy: new Set(),
          };
          this.seed.markers.unshift(record);
          const viewer = this.activeViewerRecord();
          if (viewer) {
            this.emitRealtime('marker.created', this.markerDto(record, viewer), ['map:global']);
          }
        }, 9_000),
      );

      // Через ~22 секунды — новый комментарий и уведомление (FR-15).
      this.realtimeTimers.push(
        setTimeout(() => {
          if (this.eventListeners.size === 0) return;
          const annaRecord = this.seed.users[MOCK_IDS.users.anna];
          const parent = this.seed.comments.find(
            (c) => c.id === 'k0000000-0000-4000-8000-000000000002',
          );
          const marker = this.seed.markers.find((m) => m.id === MOCK_IDS.markers.concert);
          if (!annaRecord || !parent || !marker) return;
          const comment: CommentDto = {
            id: newId(),
            marker_id: marker.id,
            parent_id: parent.id,
            author: toUserBrief(annaRecord),
            text: 'Возьмите пледы, вечером будет прохладнее.',
            status: 'published',
            mentions: [],
            replies_count: 0,
            created_at: nowIso(),
          };
          this.seed.comments.push(comment);
          parent.replies_count += 1;
          const dto = this.commentDto(comment);
          this.emitRealtime('comment.created', dto, [markerRoom(marker.id)]);
          if (parent.author.id !== annaRecord.user.id) {
            this.addNotification(parent.author.id, {
              type: 'reply',
              actor: toUserBrief(annaRecord),
              marker_id: marker.id,
              comment_id: comment.id,
            });
          }
        }, 22_000),
      );
    }
  }

  private activeViewerRecord(): MockUserRecord | null {
    if (!this.currentAuth) return null;
    return this.seed.users[this.currentAuth.user.id] ?? null;
  }

  private connectRealtime(rooms: RealtimeRoom[], handlers: RealtimeHandlers): () => void {
    const listener = (message: RealtimeEventMessage) => handlers.onEvent(message);
    this.eventListeners.add(listener);
    handlers.onStatus?.('connecting');
    const connectTimer = setTimeout(() => {
      if (this.eventListeners.has(listener)) handlers.onStatus?.('online');
    }, 250);
    this.realtimeTimers.push(connectTimer);
    this.scheduleMockRealtime(rooms);
    return () => {
      this.eventListeners.delete(listener);
      clearTimeout(connectTimer);
    };
  }
}

function recordPassword(record: MockUserRecord): string {
  return record.password;
}

export { CAMPUS_CENTER };
