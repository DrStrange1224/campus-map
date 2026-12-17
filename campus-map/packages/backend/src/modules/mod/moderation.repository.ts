import { Inject, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type {
  ModerationAction,
  ModerationTargetType,
  Role,
} from '@campus-map/shared';
import { DatabaseService } from '../../database/database.service';

export type ActionRow = {
  id: string;
  moderator_id: string;
  report_id: string | null;
  target_type: ModerationTargetType;
  target_id: string;
  action: ModerationAction;
  reason: string;
  created_at: Date | string;
  moderator_username: string;
  moderator_display_name: string;
  moderator_avatar_url: string | null;
  moderator_role: Role;
};

export type ActionCursor = { created_at: string; id: string };

const ACTION_SELECT = `
  SELECT ma.id, ma.moderator_id, ma.report_id, ma.target_type, ma.target_id,
         ma.action, ma.reason, ma.created_at,
         u.username AS moderator_username,
         u.display_name AS moderator_display_name,
         u.avatar_url AS moderator_avatar_url,
         u.role AS moderator_role
  FROM moderation_actions ma
  JOIN users u ON u.id = ma.moderator_id
`;

@Injectable()
export class ModerationRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async createAction(input: {
    moderatorId: string;
    reportId: string | null;
    targetType: ModerationTargetType;
    targetId: string;
    action: ModerationAction;
    reason: string;
  }): Promise<ActionRow> {
    const inserted = await this.db.query<{ id: string }>(
      `INSERT INTO moderation_actions (
         moderator_id, report_id, target_type, target_id, action, reason
       ) VALUES ($1::uuid, $2::uuid, $3, $4::uuid, $5, $6)
       RETURNING id`,
      [
        input.moderatorId,
        input.reportId,
        input.targetType,
        input.targetId,
        input.action,
        input.reason,
      ],
    );
    const row = await this.findById(inserted.rows[0]!.id);
    if (!row) throw new Error('Moderation action insert did not return row');
    return row;
  }

  async findById(id: string): Promise<ActionRow | null> {
    const result = await this.db.query<ActionRow>(
      `${ACTION_SELECT} WHERE ma.id = $1::uuid`,
      [id],
    );
    return result.rows[0] ?? null;
  }

  async list(params: {
    limit: number;
    cursor?: ActionCursor;
  }): Promise<ActionRow[]> {
    const conditions: string[] = [];
    const values: unknown[] = [];
    if (params.cursor) {
      values.push(params.cursor.created_at, params.cursor.id);
      const n = values.length;
      conditions.push(
        `(ma.created_at, ma.id) < ($${n - 1}::timestamptz, $${n}::uuid)`,
      );
    }
    values.push(params.limit + 1);
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await this.db.query<ActionRow>(
      `${ACTION_SELECT}
       ${where}
       ORDER BY ma.created_at DESC, ma.id DESC
       LIMIT $${values.length}`,
      values,
    );
    return result.rows;
  }

  async setUserBlocked(userId: string, blocked: boolean): Promise<boolean> {
    return this.db.withTransaction(async (client: PoolClient) => {
      const result = await client.query<{ id: string }>(
        `UPDATE users SET is_blocked = $2 WHERE id = $1::uuid RETURNING id`,
        [userId, blocked],
      );
      if (result.rows.length === 0) return false;
      if (blocked) {
        await client.query(
          `UPDATE sessions SET revoked_at = now()
           WHERE user_id = $1::uuid AND revoked_at IS NULL`,
          [userId],
        );
      }
      return true;
    });
  }

  async resolvePendingReportsForUser(userId: string): Promise<void> {
    await this.db.query(
      `UPDATE reports SET status = 'resolved'
       WHERE status = 'pending'
         AND (
           marker_id IN (SELECT id FROM markers WHERE author_id = $1::uuid)
           OR comment_id IN (SELECT id FROM comments WHERE author_id = $1::uuid)
         )`,
      [userId],
    );
  }
}
