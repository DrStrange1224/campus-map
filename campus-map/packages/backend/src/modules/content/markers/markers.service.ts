import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  CACHE_POLICY,
  type CreateMarkerCommand,
  type ListMarkersQuery,
  type MarkerDto,
  type MarkerLikeDto,
  type MarkerPhotoDto,
  type MarkerType,
  type MarkersService as MarkersServiceContract,
  type Page,
  type PointDto,
  type UpdateMarkerCommand,
  type UserBriefDto,
  type Viewer,
} from '@campus-map/shared';
import { AppException } from '../../../common/http/app-exception';
import { GeoLookupService } from '../../geodata/geo-lookup.service';
import { RealtimeService } from '../../rt/realtime.service';
import { UploadsService } from '../uploads/uploads.service';
import {
  MarkersRepository,
  type MarkerCreateInput,
  type MarkerListFilter,
  type MarkerRow,
  type MarkerUpdateInput,
} from './markers.repository';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function parseDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function validation(field: string, code: string, message: string): AppException {
  return AppException.validation([{ field, code, message }]);
}

type MarkerTypeFields = {
  event_starts_at: Date | null;
  question_deadline: Date | null;
  incident_is_dangerous: boolean | null;
};

function validateFields(
  type: MarkerType,
  fields: MarkerTypeFields,
  now: Date,
): void {
  if (type === 'event') {
    const starts = fields.event_starts_at;
    if (!starts) {
      throw validation('event_starts_at', 'REQUIRED', 'Для события нужна дата и время');
    }
    if (starts.getTime() <= now.getTime()) {
      throw validation('event_starts_at', 'FUTURE', 'Событие должно быть в будущем');
    }
    if (starts.getTime() > now.getTime() + 365 * DAY_MS) {
      throw validation(
        'event_starts_at',
        'TOO_FAR',
        'Событие не дальше года вперёд',
      );
    }
  }
  if (type === 'question') {
    const deadline = fields.question_deadline;
    if (!deadline) {
      throw validation('question_deadline', 'REQUIRED', 'Для вопроса нужен дедлайн');
    }
    if (deadline.getTime() <= now.getTime()) {
      throw validation('question_deadline', 'FUTURE', 'Дедлайн должен быть позже сейчас');
    }
    if (deadline.getTime() > now.getTime() + 30 * DAY_MS) {
      throw validation(
        'question_deadline',
        'TOO_FAR',
        'Дедлайн не дальше 30 дней',
      );
    }
  }
  if (type === 'incident' && typeof fields.incident_is_dangerous !== 'boolean') {
    throw validation(
      'incident_is_dangerous',
      'REQUIRED',
      'Укажите, опасно ли происшествие',
    );
  }
}

function markerTypeFields(input: {
  event_starts_at?: string;
  question_deadline?: string;
  incident_is_dangerous?: boolean;
}): MarkerTypeFields {
  return {
    event_starts_at: input.event_starts_at ? new Date(input.event_starts_at) : null,
    question_deadline: input.question_deadline
      ? new Date(input.question_deadline)
      : null,
    incident_is_dangerous:
      input.incident_is_dangerous === undefined
        ? null
        : input.incident_is_dangerous,
  };
}

/** Срок жизни метки зависит от типа; вычисляется сервером (lab2.md). */
export function computeExpiresAt(
  type: MarkerType,
  fields: MarkerTypeFields,
  createdAt: Date,
): Date {
  if (type === 'event' && fields.event_starts_at) {
    return new Date(fields.event_starts_at.getTime() + DAY_MS);
  }
  if (type === 'question' && fields.question_deadline) {
    return new Date(fields.question_deadline.getTime());
  }
  if (type === 'incident') {
    return new Date(createdAt.getTime() + DAY_MS);
  }
  return new Date(createdAt.getTime() + 7 * DAY_MS);
}

function encodeCursor(cursor: MarkerListFilter['cursor']): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeCursor(
  raw: string | undefined,
  kind: 'recent' | 'top' | 'distance',
): MarkerListFilter['cursor'] {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    ) as Record<string, unknown>;
    if (parsed.kind !== kind) throw new Error('cursor kind mismatch');
    if (kind === 'recent') {
      if (typeof parsed.created_at !== 'string' || typeof parsed.id !== 'string') {
        throw new Error('bad recent cursor');
      }
      return { kind, created_at: parsed.created_at, id: parsed.id };
    }
    if (kind === 'top') {
      if (
        typeof parsed.likes_count !== 'number' ||
        typeof parsed.created_at !== 'string' ||
        typeof parsed.id !== 'string'
      ) {
        throw new Error('bad top cursor');
      }
      return {
        kind,
        likes_count: parsed.likes_count,
        created_at: parsed.created_at,
        id: parsed.id,
      };
    }
    if (typeof parsed.distance_m !== 'number' || typeof parsed.id !== 'string') {
      throw new Error('bad distance cursor');
    }
    return { kind, distance_m: parsed.distance_m, id: parsed.id };
  } catch {
    throw validation('cursor', 'INVALID_CURSOR', 'Некорректный курсор');
  }
}

function cursorFor(kind: 'recent' | 'top' | 'distance', row: MarkerRow) {
  if (kind === 'recent') {
    return { kind, created_at: toIso(row.created_at), id: row.id } as const;
  }
  if (kind === 'top') {
    return {
      kind,
      likes_count: Number(row.likes_count),
      created_at: toIso(row.created_at),
      id: row.id,
    } as const;
  }
  return {
    kind,
    distance_m: Number(row.distance_m ?? 0),
    id: row.id,
  } as const;
}

@Injectable()
export class MarkersService implements MarkersServiceContract {
  constructor(
    @Inject(MarkersRepository) private readonly repo: MarkersRepository,
    @Inject(UploadsService) private readonly uploads: UploadsService,
    @Inject(GeoLookupService) private readonly geo: GeoLookupService,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
  ) {}

  async list(
    query: ListMarkersQuery,
    viewer: Viewer,
  ): Promise<Page<MarkerDto>> {
    if (query.bbox && query.near) {
      throw validation('near', 'CONFLICT', 'bbox и near взаимоисключающие');
    }
    const limit = query.limit ?? 20;
    const sort = query.sort ?? (query.near ? 'distance' : 'recent');
    if (sort === 'distance' && !query.near) {
      throw validation('sort', 'REQUIRED', 'sort=distance требует near');
    }
    const cursor = decodeCursor(query.cursor, sort);
    const isModerator =
      viewer.role === 'moderator' || viewer.role === 'admin';

    const rows = await this.repo.list({
      viewer,
      bbox: query.bbox,
      near: query.near,
      types: query.types,
      from: query.from,
      to: query.to,
      author_id: query.author_id,
      sort,
      include_hidden: isModerator ? query.include_hidden : false,
      include_expired: query.include_expired,
      limit,
      cursor,
    });

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const items = await this.toDtos(pageRows);
    const last = pageRows[pageRows.length - 1];
    return {
      items,
      next_cursor: hasMore && last ? encodeCursor(cursorFor(sort, last)) : null,
    };
  }

  async get(id: string, viewer: Viewer): Promise<MarkerDto> {
    const row = await this.repo.findById(id, viewer.id);
    if (!row || !this.canView(row, viewer)) {
      throw new AppException('MARKER_NOT_FOUND', { detail: 'Метка не найдена' });
    }
    const [dto] = await this.toDtos([row]);
    return dto!;
  }

  async create(
    cmd: CreateMarkerCommand,
    viewer: Viewer,
    idempotencyKey?: string,
  ): Promise<MarkerDto> {
    const now = new Date();
    const fields = markerTypeFields(cmd);
    const normalized: MarkerTypeFields = {
      event_starts_at: cmd.type === 'event' ? fields.event_starts_at : null,
      question_deadline:
        cmd.type === 'question' ? fields.question_deadline : null,
      incident_is_dangerous:
        cmd.type === 'incident' ? fields.incident_is_dangerous : null,
    };
    validateFields(cmd.type, normalized, now);

    const photos = cmd.photos ?? [];
    await this.validatePhotos(photos);

    const endpoint = 'POST /markers';
    const requestHash = createHash('sha256')
      .update(JSON.stringify(cmd))
      .digest('hex');
    if (idempotencyKey) {
      const existing = await this.repo.findIdempotency(
        viewer.id,
        endpoint,
        idempotencyKey,
      );
      if (existing) {
        if (existing.request_hash !== requestHash) {
          throw new AppException('BAD_REQUEST', {
            detail: 'Idempotency-Key уже использован с другим телом запроса',
          });
        }
        return existing.response_body as MarkerDto;
      }
    }

    const input: MarkerCreateInput = {
      author_id: viewer.id,
      type: cmd.type,
      text: cmd.text,
      location: cmd.location,
      event_starts_at: normalized.event_starts_at,
      question_deadline: normalized.question_deadline,
      incident_is_dangerous: normalized.incident_is_dangerous,
      expires_at: computeExpiresAt(cmd.type, normalized, now),
      photos,
    };
    const id = await this.repo.createMarker(input);
    const dto = await this.get(id, viewer);

    if (idempotencyKey) {
      await this.repo.saveIdempotency({
        userId: viewer.id,
        endpoint,
        key: idempotencyKey,
        requestHash,
        responseBody: dto,
        expiresAt: new Date(
          Date.now() + CACHE_POLICY.idempotencyKeyTtlHours * HOUR_MS,
        ),
      });
    }

    const buildingId = await this.geo.findBuildingAtPoint(
      cmd.location.lat,
      cmd.location.lon,
    );
    const rooms = [
      'map:global' as const,
      ...(buildingId ? ([`map:${buildingId}`] as const) : []),
      `marker:${id}` as const,
      `user:${viewer.id}` as const,
    ];
    await this.realtime.publish('marker.created', [...rooms], dto);
    return dto;
  }

  async update(
    id: string,
    cmd: UpdateMarkerCommand & { type?: string },
    viewer: Viewer,
  ): Promise<MarkerDto> {
    if (cmd.type !== undefined) {
      throw new AppException('TYPE_IMMUTABLE', {
        detail: 'Тип метки нельзя изменить',
      });
    }
    const row = await this.repo.findById(id, viewer.id);
    if (!row || !this.canView(row, viewer)) {
      throw new AppException('MARKER_NOT_FOUND', { detail: 'Метка не найдена' });
    }
    if (row.author_id !== viewer.id) {
      throw new AppException('FORBIDDEN_ROLE', {
        detail: 'Редактировать метку может только автор',
      });
    }

    const isEventField = cmd.event_starts_at !== undefined;
    const isQuestionField = cmd.question_deadline !== undefined;
    const isIncidentField = cmd.incident_is_dangerous !== undefined;
    const forbidden =
      (isEventField && row.type !== 'event') ||
      (isQuestionField && row.type !== 'question') ||
      (isIncidentField && row.type !== 'incident');
    if (forbidden) {
      const field = isEventField
        ? 'event_starts_at'
        : isQuestionField
          ? 'question_deadline'
          : 'incident_is_dangerous';
      throw validation(field, 'NOT_APPLICABLE', 'Поле не относится к типу метки');
    }

    const merged: MarkerTypeFields = {
      event_starts_at:
        cmd.event_starts_at !== undefined
          ? new Date(cmd.event_starts_at)
          : row.event_starts_at
            ? parseDate(row.event_starts_at)
            : null,
      question_deadline:
        cmd.question_deadline !== undefined
          ? new Date(cmd.question_deadline)
          : row.question_deadline
            ? parseDate(row.question_deadline)
            : null,
      incident_is_dangerous:
        cmd.incident_is_dangerous !== undefined
          ? cmd.incident_is_dangerous
          : row.incident_is_dangerous,
    };
    if (isEventField || isQuestionField || isIncidentField) {
      validateFields(row.type, merged, new Date());
    }
    if (cmd.photos !== undefined) {
      await this.validatePhotos(cmd.photos);
    }

    const updatedFields: string[] = [];
    const input: MarkerUpdateInput = {};
    if (cmd.text !== undefined) {
      input.text = cmd.text;
      updatedFields.push('text');
    }
    if (cmd.location !== undefined) {
      input.location = cmd.location;
      updatedFields.push('location');
    }
    if (cmd.event_starts_at !== undefined) {
      input.event_starts_at = new Date(cmd.event_starts_at);
      updatedFields.push('event_starts_at');
    }
    if (cmd.question_deadline !== undefined) {
      input.question_deadline = new Date(cmd.question_deadline);
      updatedFields.push('question_deadline');
    }
    if (cmd.incident_is_dangerous !== undefined) {
      input.incident_is_dangerous = cmd.incident_is_dangerous;
      updatedFields.push('incident_is_dangerous');
    }
    if (cmd.photos !== undefined) {
      input.photos = cmd.photos;
      updatedFields.push('photos');
    }
    if (input.event_starts_at !== undefined || input.question_deadline !== undefined) {
      input.expires_at = computeExpiresAt(
        row.type,
        merged,
        parseDate(row.created_at),
      );
      updatedFields.push('expires_at');
    }

    await this.repo.updateMarker(id, input);
    const dto = await this.get(id, viewer);
    await this.realtime.publish(
      'marker.updated',
      [`marker:${id}`],
      { marker: dto, changed_fields: updatedFields },
    );
    return dto;
  }

  async remove(id: string, viewer: Viewer): Promise<void> {
    const row = await this.repo.findById(id, viewer.id);
    if (!row || !this.canView(row, viewer)) {
      throw new AppException('MARKER_NOT_FOUND', { detail: 'Метка не найдена' });
    }
    const isModerator =
      viewer.role === 'moderator' || viewer.role === 'admin';
    if (row.author_id !== viewer.id && !isModerator) {
      throw new AppException('FORBIDDEN_ROLE', {
        detail: 'Удалить метку может автор или модератор',
      });
    }
    await this.repo.setStatus(id, 'deleted');
    await this.realtime.publish('marker.hidden', [`marker:${id}`], {
      marker_id: id,
      reason: 'moderation',
    });
  }

  async like(id: string, viewer: Viewer): Promise<MarkerLikeDto> {
    const row = await this.requirePublished(id, viewer);
    this.assertNotExpired(row);
    const likesCount = await this.repo.addLike(id, viewer.id);
    await this.realtime.publish('marker.likes_updated', [`marker:${id}`], {
      marker_id: id,
      likes_count: likesCount,
    });
    return { likes_count: likesCount, liked_by_me: true };
  }

  async unlike(id: string, viewer: Viewer): Promise<MarkerLikeDto> {
    const row = await this.requirePublished(id, viewer);
    this.assertNotExpired(row);
    const likesCount = await this.repo.removeLike(id, viewer.id);
    await this.realtime.publish('marker.likes_updated', [`marker:${id}`], {
      marker_id: id,
      likes_count: likesCount,
    });
    return { likes_count: likesCount, liked_by_me: false };
  }

  async resolve(id: string, viewer: Viewer): Promise<MarkerDto> {
    const row = await this.repo.findById(id, viewer.id);
    if (!row || !this.canView(row, viewer)) {
      throw new AppException('MARKER_NOT_FOUND', { detail: 'Метка не найдена' });
    }
    if (row.type !== 'question') {
      throw validation('type', 'NOT_QUESTION', 'Решить можно только вопрос');
    }
    const isModerator =
      viewer.role === 'moderator' || viewer.role === 'admin';
    if (row.author_id !== viewer.id && !isModerator) {
      throw new AppException('FORBIDDEN_ROLE', {
        detail: 'Закрыть вопрос может автор или модератор',
      });
    }
    const resolvedAt = row.resolved_at ? parseDate(row.resolved_at) : new Date();
    await this.repo.setResolved(id, resolvedAt);
    const dto = await this.get(id, viewer);
    await this.realtime.publish(
      'marker.resolved',
      ['map:global', `marker:${id}`],
      { marker_id: id, resolved_at: resolvedAt.toISOString() },
    );
    return dto;
  }

  /**
   * Служебные методы для MOD: доступ к любой метке без фильтра видимости,
   * изменение статуса с публикацией realtime-события и предпросмотр.
   */
  async lookupRaw(id: string): Promise<MarkerRow | null> {
    return this.repo.findById(id, id);
  }

  async moderationStatus(
    id: string,
    status: 'published' | 'hidden' | 'deleted',
    reason: 'moderation' | 'auto_reports' = 'moderation',
  ): Promise<void> {
    await this.repo.setStatus(id, status);
    if (status === 'published') {
      const row = await this.repo.findById(id, id);
      if (row) {
        const [dto] = await this.toDtos([row]);
        await this.realtime.publish(
          'marker.updated',
          ['map:global', `marker:${id}`],
          { marker: dto!, changed_fields: ['status'] },
        );
      }
      return;
    }
    await this.realtime.publish(
      'marker.hidden',
      ['map:global', `marker:${id}`],
      { marker_id: id, reason },
    );
  }

  async moderationPreview(id: string): Promise<string | null> {
    const row = await this.repo.findById(id, id);
    if (!row) return null;
    return row.text.length > 200 ? `${row.text.slice(0, 197)}...` : row.text;
  }

  private async requirePublished(id: string, viewer: Viewer): Promise<MarkerRow> {
    const row = await this.repo.findById(id, viewer.id);
    if (!row || !this.canView(row, viewer) || row.status !== 'published') {
      throw new AppException('MARKER_NOT_FOUND', { detail: 'Метка не найдена' });
    }
    return row;
  }

  private assertNotExpired(row: MarkerRow): void {
    if (parseDate(row.expires_at).getTime() <= Date.now()) {
      throw new AppException('MARKER_EXPIRED', {
        detail: 'Метка истекла',
      });
    }
  }

  private canView(row: MarkerRow, viewer: Viewer): boolean {
    const isModerator =
      viewer.role === 'moderator' || viewer.role === 'admin';
    if (row.status === 'published') return true;
    if (row.status === 'hidden') {
      return isModerator || row.author_id === viewer.id;
    }
    return isModerator;
  }

  private async validatePhotos(
    photos: { storage_key: string; sort_order: number }[],
  ): Promise<void> {
    for (const photo of photos) {
      await this.uploads.verifyMarkerPhotoKey(photo.storage_key);
    }
  }

  private async toDtos(rows: MarkerRow[]): Promise<MarkerDto[]> {
    if (rows.length === 0) return [];
    const photos = await this.repo.photos(rows.map((row) => row.id));
    const photosByMarker = new Map<string, MarkerPhotoDto[]>();
    for (const photo of photos) {
      const list = photosByMarker.get(photo.marker_id) ?? [];
      list.push({
        id: photo.id,
        url: this.uploads.photoUrl(photo.storage_key),
        sort_order: photo.sort_order,
      });
      photosByMarker.set(photo.marker_id, list);
    }
    const now = Date.now();
    return rows.map((row) => {
      const author: UserBriefDto = {
        id: row.author_id,
        username: row.author_username,
        display_name: row.author_display_name,
        avatar_url: row.author_avatar_url,
        role: row.author_role,
        is_official: row.author_role === 'official',
      };
      const expiresAt = parseDate(row.expires_at);
      return {
        id: row.id,
        type: row.type,
        text: row.text,
        location: {
          lat: Number(row.lat),
          lon: Number(row.lon),
        } satisfies PointDto,
        status: row.status,
        author,
        photos: photosByMarker.get(row.id) ?? [],
        event_starts_at: row.event_starts_at ? toIso(row.event_starts_at) : null,
        question_deadline: row.question_deadline
          ? toIso(row.question_deadline)
          : null,
        incident_is_dangerous: row.incident_is_dangerous,
        resolved_at: row.resolved_at ? toIso(row.resolved_at) : null,
        expires_at: expiresAt.toISOString(),
        is_expired: expiresAt.getTime() <= now,
        likes_count: Number(row.likes_count),
        liked_by_me: Boolean(row.liked_by_me),
        comments_count: Number(row.comments_count),
        distance_m:
          row.distance_m === null || row.distance_m === undefined
            ? null
            : Math.round(Number(row.distance_m) * 10) / 10,
        created_at: toIso(row.created_at),
        updated_at: toIso(row.updated_at),
      };
    });
  }
}
