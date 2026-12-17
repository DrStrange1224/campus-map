import { Inject, Injectable } from '@nestjs/common';
import type { ReportReason, ReportStatus, Role } from '@campus-map/shared';
import { DatabaseService } from '../../database/database.service';

export type ReportRow = {
  id: string;
  reporter_id: string;
  marker_id: string | null;
  comment_id: string | null;
  reason: ReportReason;
  status: ReportStatus;
  created_at: Date | string;
  reporter_username: string;
  reporter_display_name: string;
  reporter_avatar_url: string | null;
  reporter_role: Role;
};

export type ReportCursor = { created_at: string; id: string };

const REPORT_SELECT = `
  SELECT r.id, r.reporter_id, r.marker_id, r.comment_id, r.reason, r.status,
         r.created_at,
         u.username AS reporter_username,
         u.display_name AS reporter_display_name,
         u.avatar_url AS reporter_avatar_url,
         u.role AS reporter_role
  FROM reports r
  JOIN users u ON u.id = r.reporter_id
`;

@Injectable()
export class ReportsRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async create(input: {
    reporterId: string;
    markerId: string | null;
    commentId: string | null;
    reason: ReportReason;
  }): Promise<ReportRow> {
    const inserted = await this.db.query<{ id: string }>(
      `INSERT INTO reports (reporter_id, marker_id, comment_id, reason)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4)
       RETURNING id`,
      [input.reporterId, input.markerId, input.commentId, input.reason],
    );
    const row = await this.findById(inserted.rows[0]!.id);
    if (!row) throw new Error('Report insert did not return row');
    return row;
  }

  async findById(id: string): Promise<ReportRow | null> {
    const result = await this.db.query<ReportRow>(
      `${REPORT_SELECT} WHERE r.id = $1::uuid`,
      [id],
    );
    return result.rows[0] ?? null;
  }

  async findDuplicate(input: {
    reporterId: string;
    markerId: string | null;
    commentId: string | null;
  }): Promise<ReportRow | null> {
    const result = await this.db.query<ReportRow>(
      `${REPORT_SELECT}
       WHERE r.reporter_id = $1::uuid
         AND (($2::uuid IS NOT NULL AND r.marker_id = $2::uuid)
           OR ($3::uuid IS NOT NULL AND r.comment_id = $3::uuid))
       LIMIT 1`,
      [input.reporterId, input.markerId, input.commentId],
    );
    return result.rows[0] ?? null;
  }

  async countPendingForTarget(input: {
    markerId: string | null;
    commentId: string | null;
  }): Promise<number> {
    const result = await this.db.query<{ count: number }>(
      `SELECT count(*)::int AS count
       FROM reports
       WHERE status = 'pending'
         AND (($1::uuid IS NOT NULL AND marker_id = $1::uuid)
           OR ($2::uuid IS NOT NULL AND comment_id = $2::uuid))`,
      [input.markerId, input.commentId],
    );
    return result.rows[0]?.count ?? 0;
  }

  async list(params: {
    status?: ReportStatus;
    limit: number;
    cursor?: ReportCursor;
  }): Promise<ReportRow[]> {
    const conditions: string[] = [];
    const values: unknown[] = [];
    if (params.status) {
      values.push(params.status);
      conditions.push(`r.status = $${values.length}`);
    }
    if (params.cursor) {
      values.push(params.cursor.created_at, params.cursor.id);
      const n = values.length;
      conditions.push(
        `(r.created_at, r.id) < ($${n - 1}::timestamptz, $${n}::uuid)`,
      );
    }
    values.push(params.limit + 1);
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await this.db.query<ReportRow>(
      `${REPORT_SELECT}
       ${where}
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT $${values.length}`,
      values,
    );
    return result.rows;
  }

  async updateStatus(id: string, status: ReportStatus): Promise<boolean> {
    const result = await this.db.query<{ id: string }>(
      `UPDATE reports SET status = $2 WHERE id = $1::uuid RETURNING id`,
      [id, status],
    );
    return result.rows.length > 0;
  }
}
