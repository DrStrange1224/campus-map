import { Inject, Injectable } from '@nestjs/common';
import type {
  ApplyModerationActionRequest,
  ModerationActionDto,
  ModerationService as ModerationServiceContract,
  Page,
  PageQuery,
  UserBriefDto,
  Viewer,
} from '@campus-map/shared';
import { AppException } from '../../common/http/app-exception';
import { CommentsService } from '../content/comments/comments.service';
import { MarkersService } from '../content/markers/markers.service';
import { RealtimeService } from '../rt/realtime.service';
import {
  ModerationRepository,
  type ActionRow,
} from './moderation.repository';
import { ReportsRepository } from './reports.repository';
import { requireModerator } from './reports.service';

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function encodeCursor(cursor: { created_at: string; id: string }): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeCursor(
  raw: string | undefined,
): { created_at: string; id: string } | undefined {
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

function toDto(row: ActionRow): ModerationActionDto {
  const moderator: UserBriefDto = {
    id: row.moderator_id,
    username: row.moderator_username,
    display_name: row.moderator_display_name,
    avatar_url: row.moderator_avatar_url,
    role: row.moderator_role,
    is_official: row.moderator_role === 'official',
  };
  return {
    id: row.id,
    moderator,
    report_id: row.report_id,
    target_type: row.target_type,
    target_id: row.target_id,
    action: row.action,
    reason: row.reason,
    created_at: toIso(row.created_at),
  };
}

function actionTargetError(
  field: string,
  message: string,
): AppException {
  return AppException.validation([
    { field, code: 'INVALID_COMBINATION', message },
  ]);
}

@Injectable()
export class ModerationService implements ModerationServiceContract {
  constructor(
    @Inject(ModerationRepository) private readonly repo: ModerationRepository,
    @Inject(ReportsRepository) private readonly reports: ReportsRepository,
    @Inject(MarkersService) private readonly markers: MarkersService,
    @Inject(CommentsService) private readonly comments: CommentsService,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
  ) {}

  async apply(
    cmd: ApplyModerationActionRequest,
    viewer: Viewer,
  ): Promise<ModerationActionDto> {
    requireModerator(viewer);

    const isUserAction = cmd.action === 'block' || cmd.action === 'unblock';
    if (isUserAction && cmd.target_type !== 'user') {
      throw actionTargetError(
        'target_type',
        'Действия block/unblock применяются только к пользователю',
      );
    }
    if (!isUserAction && cmd.target_type === 'user') {
      throw actionTargetError(
        'target_type',
        'Действия approve/hide/delete не применяются к пользователю',
      );
    }

    if (cmd.report_id) {
      const report = await this.reports.findById(cmd.report_id);
      if (!report) {
        throw new AppException('MARKER_NOT_FOUND', {
          detail: 'Жалоба не найдена',
        });
      }
    }

    if (cmd.target_type === 'marker') {
      const marker = await this.markers.lookupRaw(cmd.target_id);
      if (!marker) {
        throw new AppException('MARKER_NOT_FOUND', {
          detail: 'Метка не найдена',
        });
      }
      if (cmd.action === 'approve') {
        if (marker.status === 'hidden') {
          await this.markers.moderationStatus(cmd.target_id, 'published');
        }
      } else if (cmd.action === 'hide') {
        await this.markers.moderationStatus(cmd.target_id, 'hidden', 'moderation');
      } else if (cmd.action === 'delete') {
        await this.markers.moderationStatus(cmd.target_id, 'deleted', 'moderation');
      }
    } else if (cmd.target_type === 'comment') {
      const comment = await this.comments.lookupRaw(cmd.target_id);
      if (!comment) {
        throw new AppException('COMMENT_NOT_FOUND', {
          detail: 'Комментарий не найден',
        });
      }
      if (cmd.action === 'approve') {
        if (comment.status === 'hidden') {
          await this.comments.moderationStatus(cmd.target_id, 'published');
        }
      } else if (cmd.action === 'hide') {
        await this.comments.moderationStatus(cmd.target_id, 'hidden');
      } else if (cmd.action === 'delete') {
        await this.comments.moderationStatus(cmd.target_id, 'deleted');
      }
    } else if (cmd.target_type === 'user') {
      const blocked = cmd.action === 'block';
      const ok = await this.repo.setUserBlocked(cmd.target_id, blocked);
      if (!ok) {
        throw new AppException('MARKER_NOT_FOUND', {
          detail: 'Пользователь не найден',
        });
      }
      if (blocked) {
        await this.realtime.publish(
          'user.blocked',
          [`user:${cmd.target_id}`],
          { user_id: cmd.target_id },
        );
        await this.repo.resolvePendingReportsForUser(cmd.target_id);
      }
    }

    if (cmd.report_id) {
      const nextStatus = cmd.action === 'approve' ? 'rejected' : 'resolved';
      await this.reports.updateStatus(cmd.report_id, nextStatus);
    }

    const actionRow = await this.repo.createAction({
      moderatorId: viewer.id,
      reportId: cmd.report_id ?? null,
      targetType: cmd.target_type,
      targetId: cmd.target_id,
      action: cmd.action,
      reason: cmd.reason,
    });
    return toDto(actionRow);
  }

  async history(query: PageQuery, viewer: Viewer): Promise<Page<ModerationActionDto>> {
    requireModerator(viewer);
    const limit = query.limit ?? 20;
    const rows = await this.repo.list({
      limit,
      cursor: decodeCursor(query.cursor),
    });
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];
    return {
      items: pageRows.map(toDto),
      next_cursor:
        hasMore && last
          ? encodeCursor({ created_at: toIso(last.created_at), id: last.id })
          : null,
    };
  }
}
