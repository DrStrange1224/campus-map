import { Inject, Injectable } from '@nestjs/common';
import type {
  NotificationDto,
  NotificationsService as NotificationsServiceContract,
  NotificationType,
  Page,
  Viewer,
} from '@campus-map/shared';
import { AppException } from '../../../common/http/app-exception';
import {
  NotificationsRepository,
  toNotificationDto,
  type NotificationCursor,
} from './notifications.repository';

function encodeCursor(cursor: NotificationCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeCursor(raw: string | undefined): NotificationCursor | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    ) as Partial<NotificationCursor>;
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

@Injectable()
export class NotificationsService implements NotificationsServiceContract {
  constructor(
    @Inject(NotificationsRepository) private readonly repo: NotificationsRepository,
  ) {}

  async list(
    query: { limit?: number; cursor?: string; unread_only?: boolean },
    viewer: Viewer,
  ): Promise<Page<NotificationDto>> {
    const limit = query.limit ?? 20;
    const rows = await this.repo.list({
      userId: viewer.id,
      unreadOnly: Boolean(query.unread_only),
      limit,
      cursor: decodeCursor(query.cursor),
    });
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];
    return {
      items: pageRows.map(toNotificationDto),
      next_cursor:
        hasMore && last
          ? encodeCursor({
              created_at:
                last.created_at instanceof Date
                  ? last.created_at.toISOString()
                  : new Date(last.created_at).toISOString(),
              id: last.id,
            })
          : null,
    };
  }

  async markRead(id: string, viewer: Viewer): Promise<void> {
    const ok = await this.repo.markRead(id, viewer.id);
    if (!ok) {
      throw new AppException('MARKER_NOT_FOUND', {
        detail: 'Уведомление не найдено',
      });
    }
  }

  async markAllRead(viewer: Viewer): Promise<void> {
    await this.repo.markAllRead(viewer.id);
  }

  /** Внутренний вызов из CONTENT/MOD: создаёт уведомление и возвращает DTO. */
  async notify(input: {
    userId: string;
    actorId: string | null;
    type: NotificationType;
    markerId: string | null;
    commentId: string | null;
  }): Promise<NotificationDto> {
    const row = await this.repo.create(input);
    return toNotificationDto(row);
  }
}
