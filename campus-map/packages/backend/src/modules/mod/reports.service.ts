import { Inject, Injectable } from '@nestjs/common';
import {
  MODERATION_POLICY,
  type Page,
  type PageQuery,
  type ReportDto,
  type ReportReason,
  type ReportStatus,
  type ReportTargetDto,
  type ReportsService as ReportsServiceContract,
  type UserBriefDto,
  type Viewer,
} from '@campus-map/shared';
import { AppException } from '../../common/http/app-exception';
import { CommentsService } from '../content/comments/comments.service';
import { MarkersService } from '../content/markers/markers.service';
import { ReportsRepository, type ReportRow } from './reports.repository';

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function encodeCursor(cursor: { created_at: string; id: string }): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeCursor(raw: string | undefined): { created_at: string; id: string } | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    ) as { created_at?: unknown; id?: unknown };
    if (typeof parsed.created_at !== 'string' || typeof parsed.id !== 'string') {
      throw new Error('bad cursor');
    }
    return { created_at: parsed.created_at, id: parsed.id };
  } catch {
    throw AppException.validation([
      { field: 'cursor', code: 'INVALID_CURSOR', message: 'Некорректный курсор' },
    ]);
  }
}

function requireModerator(viewer: Viewer): void {
  if (viewer.role !== 'moderator' && viewer.role !== 'admin') {
    throw new AppException('FORBIDDEN_ROLE', {
      detail: 'Доступно только модератору или администратору',
    });
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  );
}

@Injectable()
export class ReportsService implements ReportsServiceContract {
  constructor(
    @Inject(ReportsRepository) private readonly repo: ReportsRepository,
    @Inject(MarkersService) private readonly markers: MarkersService,
    @Inject(CommentsService) private readonly comments: CommentsService,
  ) {}

  async create(
    cmd: { marker_id?: string; comment_id?: string; reason: ReportReason },
    viewer: Viewer,
  ): Promise<ReportDto> {
    const hasMarker = cmd.marker_id !== undefined;
    const hasComment = cmd.comment_id !== undefined;
    if (hasMarker === hasComment) {
      throw AppException.validation([
        {
          field: 'marker_id',
          code: 'XOR',
          message: 'Укажите ровно одно из marker_id или comment_id',
        },
      ]);
    }

    let markerId: string | null = null;
    let commentId: string | null = null;
    let targetStatus: 'published' | 'hidden' | 'deleted' = 'published';

    if (cmd.marker_id) {
      const marker = await this.markers.get(cmd.marker_id, viewer);
      if (marker.status !== 'published') {
        throw new AppException('MARKER_NOT_FOUND', { detail: 'Метка не найдена' });
      }
      if (marker.is_expired) {
        throw new AppException('MARKER_EXPIRED', { detail: 'Метка истекла' });
      }
      markerId = cmd.marker_id;
      targetStatus = marker.status;
    } else if (cmd.comment_id) {
      const { comment, marker } = await this.comments.getPublishedForReport(
        cmd.comment_id,
        viewer,
      );
      if (marker.is_expired) {
        throw new AppException('MARKER_EXPIRED', { detail: 'Метка истекла' });
      }
      commentId = cmd.comment_id;
      targetStatus = comment.status;
    }

    const duplicate = await this.repo.findDuplicate({
      reporterId: viewer.id,
      markerId,
      commentId,
    });
    if (duplicate) {
      throw new AppException('ALREADY_REPORTED', {
        detail: 'Вы уже жаловались на этот объект',
      });
    }

    let created: ReportRow;
    try {
      created = await this.repo.create({
        reporterId: viewer.id,
        markerId,
        commentId,
        reason: cmd.reason,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppException('ALREADY_REPORTED', {
          detail: 'Вы уже жаловались на этот объект',
        });
      }
      throw error;
    }

    const pending = await this.repo.countPendingForTarget({
      markerId,
      commentId,
    });
    if (
      pending >= MODERATION_POLICY.autoHideReportThreshold &&
      targetStatus === 'published'
    ) {
      if (markerId) {
        await this.markers.moderationStatus(markerId, 'hidden', 'auto_reports');
      } else if (commentId) {
        await this.comments.moderationStatus(commentId, 'hidden');
      }
    }

    return this.toDto(created);
  }

  async queue(
    query: PageQuery & { status?: ReportStatus },
    viewer: Viewer,
  ): Promise<Page<ReportDto>> {
    requireModerator(viewer);
    const limit = query.limit ?? 20;
    const status = query.status ?? 'pending';
    const cursor = decodeCursor(query.cursor);
    const rows = await this.repo.list({ status, limit, cursor });
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const items = await Promise.all(pageRows.map((row) => this.toDto(row)));
    const last = pageRows[pageRows.length - 1];
    return {
      items,
      next_cursor:
        hasMore && last
          ? encodeCursor({ created_at: toIso(last.created_at), id: last.id })
          : null,
    };
  }

  async getById(id: string, viewer: Viewer): Promise<ReportDto> {
    requireModerator(viewer);
    const row = await this.repo.findById(id);
    if (!row) {
      throw new AppException('MARKER_NOT_FOUND', {
        detail: 'Жалоба не найдена',
      });
    }
    return this.toDto(row);
  }

  private async toDto(row: ReportRow): Promise<ReportDto> {
    let target: ReportTargetDto;
    if (row.marker_id) {
      const preview = await this.markers.moderationPreview(row.marker_id);
      target = {
        type: 'marker',
        id: row.marker_id,
        preview: preview ?? '[объект удалён]',
      };
    } else {
      const commentId = row.comment_id!;
      const preview = await this.comments.moderationPreview(commentId);
      target = {
        type: 'comment',
        id: commentId,
        preview: preview ?? '[объект удалён]',
      };
    }
    const reporter: UserBriefDto = {
      id: row.reporter_id,
      username: row.reporter_username,
      display_name: row.reporter_display_name,
      avatar_url: row.reporter_avatar_url,
      role: row.reporter_role,
      is_official: row.reporter_role === 'official',
    };
    return {
      id: row.id,
      reporter,
      target,
      reason: row.reason,
      status: row.status,
      created_at: toIso(row.created_at),
    };
  }
}

export { requireModerator };
