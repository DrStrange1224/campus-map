import { Inject, Injectable } from '@nestjs/common';
import {
  COMMENT_LIMITS,
  type CommentDto,
  type CommentsService as CommentsServiceContract,
  type MarkerDto,
  type Page,
  type PageQuery,
  type RealtimeRoom,
  type UserBriefDto,
  type Viewer,
} from '@campus-map/shared';
import { AppException } from '../../../common/http/app-exception';
import { RealtimeService } from '../../rt/realtime.service';
import { MarkersService } from '../markers/markers.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CommentsRepository,
  type CommentCursor,
  type CommentRow,
  type MentionRow,
} from './comments.repository';

const MENTION_PATTERN = /(?:^|[^a-z0-9._-])@([a-z0-9._-]{3,32})/gi;

export function extractMentions(text: string): string[] {
  const usernames = new Set<string>();
  for (const match of text.matchAll(MENTION_PATTERN)) {
    const username = match[1]?.toLowerCase();
    if (username) usernames.add(username);
  }
  return [...usernames];
}

function encodeCursor(cursor: CommentCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

function decodeCursor(raw: string | undefined): CommentCursor | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    ) as Partial<CommentCursor>;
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

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function brief(row: {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: UserBriefDto['role'];
}): UserBriefDto {
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    avatar_url: row.avatar_url,
    role: row.role,
    is_official: row.role === 'official',
  };
}

@Injectable()
export class CommentsService implements CommentsServiceContract {
  constructor(
    @Inject(CommentsRepository) private readonly repo: CommentsRepository,
    @Inject(MarkersService) private readonly markers: MarkersService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
  ) {}

  async list(
    markerId: string,
    query: PageQuery,
    viewer: Viewer,
  ): Promise<Page<CommentDto>> {
    await this.markers.get(markerId, viewer);
    return this.page(markerId, null, query);
  }

  async get(commentId: string, viewer: Viewer): Promise<CommentDto> {
    const row = await this.repo.findById(commentId);
    if (!row || row.status === 'deleted') {
      throw new AppException('COMMENT_NOT_FOUND', {
        detail: 'Комментарий не найден',
      });
    }
    const isModerator = viewer.role === 'moderator' || viewer.role === 'admin';
    if (!isModerator) {
      if (row.status !== 'published') {
        throw new AppException('COMMENT_NOT_FOUND', {
          detail: 'Комментарий не найден',
        });
      }
      await this.markers.get(row.marker_id, viewer);
    }
    const mentions = await this.repo.mentions([row.id]);
    return this.toDtos([row], mentions)[0]!;
  }

  async replies(
    commentId: string,
    query: PageQuery,
    viewer: Viewer,
  ): Promise<Page<CommentDto>> {
    const parent = await this.repo.findById(commentId);
    if (!parent || parent.status !== 'published') {
      throw new AppException('COMMENT_NOT_FOUND', {
        detail: 'Комментарий не найден',
      });
    }
    await this.markers.get(parent.marker_id, viewer);
    return this.page(parent.marker_id, commentId, query);
  }

  async create(
    markerId: string,
    cmd: { text: string; parent_id?: string },
    viewer: Viewer,
  ): Promise<CommentDto> {
    const marker: MarkerDto = await this.markers.get(markerId, viewer);
    if (marker.status !== 'published') {
      throw new AppException('MARKER_NOT_FOUND', { detail: 'Метка не найдена' });
    }
    if (marker.is_expired) {
      throw new AppException('MARKER_EXPIRED', { detail: 'Метка истекла' });
    }

    let parent: CommentRow | null = null;
    if (cmd.parent_id) {
      parent = await this.repo.findById(cmd.parent_id);
      if (!parent) {
        throw new AppException('COMMENT_NOT_FOUND', {
          detail: 'Родительский комментарий не найден',
        });
      }
      if (parent.marker_id !== markerId) {
        throw new AppException('PARENT_MARKER_MISMATCH', {
          detail: 'Родительский комментарий относится к другой метке',
        });
      }
      if (parent.status !== 'published') {
        throw new AppException('COMMENT_NOT_FOUND', {
          detail: 'Родительский комментарий скрыт',
        });
      }
    }

    const mentionedUsernames = extractMentions(cmd.text);
    if (mentionedUsernames.length > COMMENT_LIMITS.maxMentions) {
      throw AppException.validation([
        {
          field: 'text',
          code: 'TOO_MANY_MENTIONS',
          message: `Не более ${COMMENT_LIMITS.maxMentions} упоминаний`,
        },
      ]);
    }
    const mentionUsers = await this.repo.resolveUsernames(mentionedUsernames);
    const commentId = await this.repo.create({
      markerId,
      parentId: cmd.parent_id ?? null,
      authorId: viewer.id,
      text: cmd.text,
      mentionUserIds: mentionUsers.map((user) => user.id),
    });
    const dto = await this.getDto(commentId);

    await this.realtime.publish('comment.created', [`marker:${markerId}`], dto);

    const mentionedIds = new Set(mentionUsers.map((user) => user.id));
    for (const user of mentionUsers) {
      if (user.id === viewer.id) continue;
      const notification = await this.notifications.notify({
        userId: user.id,
        actorId: viewer.id,
        type: 'mention',
        markerId,
        commentId,
      });
      await this.realtime.publish(
        'notification.mention',
        [`user:${user.id}`],
        notification,
      );
    }

    if (
      parent &&
      parent.author_id !== viewer.id &&
      !mentionedIds.has(parent.author_id)
    ) {
      await this.notifications.notify({
        userId: parent.author_id,
        actorId: viewer.id,
        type: 'reply',
        markerId,
        commentId,
      });
    }

    return dto;
  }

  async remove(commentId: string, viewer: Viewer): Promise<void> {
    const comment = await this.repo.findById(commentId);
    if (!comment || comment.status === 'deleted') {
      throw new AppException('COMMENT_NOT_FOUND', {
        detail: 'Комментарий не найден',
      });
    }
    const isModerator =
      viewer.role === 'moderator' || viewer.role === 'admin';
    if (comment.author_id !== viewer.id && !isModerator) {
      throw new AppException('FORBIDDEN_ROLE', {
        detail: 'Удалить комментарий может автор или модератор',
      });
    }
    await this.repo.setStatus(commentId, 'deleted');
    const rooms: RealtimeRoom[] = [`marker:${comment.marker_id}`];
    await this.realtime.publish('comment.hidden', rooms, {
      comment_id: commentId,
      marker_id: comment.marker_id,
    });
  }

  /** Служебные методы для MOD/REPORTS: сырые данные и смена статуса. */
  async lookupRaw(commentId: string): Promise<CommentRow | null> {
    return this.repo.findById(commentId);
  }

  async getPublishedForReport(
    commentId: string,
    viewer: Viewer,
  ): Promise<{ comment: CommentRow; marker: MarkerDto }> {
    const comment = await this.repo.findById(commentId);
    if (!comment || comment.status !== 'published') {
      throw new AppException('COMMENT_NOT_FOUND', {
        detail: 'Комментарий не найден',
      });
    }
    const marker = await this.markers.get(comment.marker_id, viewer);
    return { comment, marker };
  }

  async moderationStatus(
    commentId: string,
    status: 'published' | 'hidden' | 'deleted',
  ): Promise<void> {
    const comment = await this.repo.findById(commentId);
    await this.repo.setStatus(commentId, status);
    if (comment && status !== 'published') {
      const rooms: RealtimeRoom[] = [`marker:${comment.marker_id}`];
      await this.realtime.publish('comment.hidden', rooms, {
        comment_id: commentId,
        marker_id: comment.marker_id,
      });
    }
  }

  async moderationPreview(commentId: string): Promise<string | null> {
    const comment = await this.repo.findById(commentId);
    if (!comment) return null;
    return comment.text.length > 200
      ? `${comment.text.slice(0, 197)}...`
      : comment.text;
  }

  private async page(
    markerId: string,
    parentId: string | null,
    query: PageQuery,
  ): Promise<Page<CommentDto>> {
    const limit = query.limit ?? 20;
    const rows = await this.repo.list({
      markerId,
      parentId,
      limit,
      cursor: decodeCursor(query.cursor),
    });
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const mentions = await this.repo.mentions(pageRows.map((row) => row.id));
    const last = pageRows[pageRows.length - 1];
    return {
      items: this.toDtos(pageRows, mentions),
      next_cursor:
        hasMore && last
          ? encodeCursor({
              created_at: toIso(last.created_at),
              id: last.id,
            })
          : null,
    };
  }

  private async getDto(commentId: string): Promise<CommentDto> {
    const row = await this.repo.findById(commentId);
    if (!row) {
      throw new AppException('COMMENT_NOT_FOUND', {
        detail: 'Комментарий не найден',
      });
    }
    const mentions = await this.repo.mentions([row.id]);
    return this.toDtos([row], mentions)[0]!;
  }

  private toDtos(rows: CommentRow[], mentions: MentionRow[]): CommentDto[] {
    const byComment = new Map<string, UserBriefDto[]>();
    for (const mention of mentions) {
      const list = byComment.get(mention.comment_id) ?? [];
      list.push(brief(mention));
      byComment.set(mention.comment_id, list);
    }
    return rows.map((row) => ({
      id: row.id,
      marker_id: row.marker_id,
      parent_id: row.parent_id,
      author: brief({
        id: row.author_id,
        username: row.author_username,
        display_name: row.author_display_name,
        avatar_url: row.author_avatar_url,
        role: row.author_role,
      }),
      text: row.text,
      status: row.status,
      mentions: byComment.get(row.id) ?? [],
      replies_count: Number(row.replies_count),
      created_at: toIso(row.created_at),
    }));
  }
}
