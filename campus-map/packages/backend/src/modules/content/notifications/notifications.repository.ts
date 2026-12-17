import { Inject, Injectable } from '@nestjs/common';
import type { NotificationDto, NotificationType, Role } from '@campus-map/shared';
import { DatabaseService } from '../../../database/database.service';

export type NotificationRow = {
  id: string;
  user_id: string;
  actor_id: string | null;
  type: NotificationType;
  marker_id: string | null;
  comment_id: string | null;
  is_read: boolean;
  created_at: Date | string;
  actor_username: string | null;
  actor_display_name: string | null;
  actor_avatar_url: string | null;
  actor_role: Role | null;
};

export type NotificationCursor = { created_at: string; id: string };

const NOTIFICATION_SELECT = `
  SELECT n.id, n.user_id, n.actor_id, n.type, n.marker_id, n.comment_id,
         n.is_read, n.created_at,
         u.username AS actor_username, u.display_name AS actor_display_name,
         u.avatar_url AS actor_avatar_url, u.role AS actor_role
  FROM notifications n
  LEFT JOIN users u ON u.id = n.actor_id
`;

@Injectable()
export class NotificationsRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async list(params: {
    userId: string;
    unreadOnly: boolean;
    limit: number;
    cursor?: NotificationCursor;
  }): Promise<NotificationRow[]> {
    const conditions = ['n.user_id = $1::uuid'];
    const values: unknown[] = [params.userId];
    if (params.unreadOnly) conditions.push('n.is_read = false');
    if (params.cursor) {
      values.push(params.cursor.created_at, params.cursor.id);
      const n = values.length;
      conditions.push(
        `(n.created_at, n.id) < ($${n - 1}::timestamptz, $${n}::uuid)`,
      );
    }
    values.push(params.limit + 1);
    const result = await this.db.query<NotificationRow>(
      `${NOTIFICATION_SELECT}
       WHERE ${conditions.join(' AND ')}
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT $${values.length}`,
      values,
    );
    return result.rows;
  }

  async findById(id: string): Promise<NotificationRow | null> {
    const result = await this.db.query<NotificationRow>(
      `${NOTIFICATION_SELECT} WHERE n.id = $1::uuid`,
      [id],
    );
    return result.rows[0] ?? null;
  }

  async create(input: {
    userId: string;
    actorId: string | null;
    type: NotificationType;
    markerId: string | null;
    commentId: string | null;
  }): Promise<NotificationRow> {
    const inserted = await this.db.query<{ id: string }>(
      `INSERT INTO notifications (user_id, actor_id, type, marker_id, comment_id)
       VALUES ($1::uuid, $2::uuid, $3, $4::uuid, $5::uuid)
       RETURNING id`,
      [
        input.userId,
        input.actorId,
        input.type,
        input.markerId,
        input.commentId,
      ],
    );
    const row = await this.findById(inserted.rows[0]!.id);
    if (!row) {
      throw new Error('Notification insert did not return row');
    }
    return row;
  }

  async markRead(id: string, userId: string): Promise<boolean> {
    const result = await this.db.query<{ id: string }>(
      `UPDATE notifications SET is_read = true
       WHERE id = $1::uuid AND user_id = $2::uuid
       RETURNING id`,
      [id, userId],
    );
    return result.rows.length > 0;
  }

  async markAllRead(userId: string): Promise<void> {
    await this.db.query(
      `UPDATE notifications SET is_read = true
       WHERE user_id = $1::uuid AND is_read = false`,
      [userId],
    );
  }
}

export function toNotificationDto(row: NotificationRow): NotificationDto {
  return {
    id: row.id,
    type: row.type,
    actor:
      row.actor_id && row.actor_username !== null
        ? {
            id: row.actor_id,
            username: row.actor_username,
            display_name: row.actor_display_name ?? row.actor_username,
            avatar_url: row.actor_avatar_url,
            role: row.actor_role ?? 'student',
            is_official: row.actor_role === 'official',
          }
        : null,
    marker_id: row.marker_id,
    comment_id: row.comment_id,
    is_read: row.is_read,
    created_at:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : new Date(row.created_at).toISOString(),
  };
}
