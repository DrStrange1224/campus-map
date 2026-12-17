import { Inject, Injectable } from '@nestjs/common';
import type { ContentStatus, Role } from '@campus-map/shared';
import { DatabaseService } from '../../../database/database.service';

export type CommentRow = {
  id: string;
  marker_id: string;
  parent_id: string | null;
  author_id: string;
  text: string;
  status: ContentStatus;
  created_at: Date | string;
  author_username: string;
  author_display_name: string;
  author_avatar_url: string | null;
  author_role: Role;
  replies_count: number | string;
};

export type MentionRow = {
  comment_id: string;
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: Role;
};

export type CommentCursor = { created_at: string; id: string };

export type MentionUserRow = {
  id: string;
  username: string;
};

const COMMENT_SELECT = `
  SELECT c.id, c.marker_id, c.parent_id, c.author_id, c.text, c.status,
         c.created_at,
         u.username AS author_username, u.display_name AS author_display_name,
         u.avatar_url AS author_avatar_url, u.role AS author_role,
         (SELECT count(*)::int FROM comments r
          WHERE r.parent_id = c.id AND r.status = 'published') AS replies_count
  FROM comments c
  JOIN users u ON u.id = c.author_id
`;

@Injectable()
export class CommentsRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async list(params: {
    markerId: string;
    parentId: string | null;
    limit: number;
    cursor?: CommentCursor;
  }): Promise<CommentRow[]> {
    const conditions = [
      'c.marker_id = $1::uuid',
      "c.status = 'published'",
    ];
    const values: unknown[] = [params.markerId];
    if (params.parentId) {
      values.push(params.parentId);
      conditions.push(`c.parent_id = $${values.length}::uuid`);
    } else {
      conditions.push('c.parent_id IS NULL');
    }
    if (params.cursor) {
      values.push(params.cursor.created_at, params.cursor.id);
      const n = values.length;
      conditions.push(
        `(c.created_at, c.id) > ($${n - 1}::timestamptz, $${n}::uuid)`,
      );
    }
    values.push(params.limit + 1);
    const result = await this.db.query<CommentRow>(
      `${COMMENT_SELECT}
       WHERE ${conditions.join(' AND ')}
       ORDER BY c.created_at ASC, c.id ASC
       LIMIT $${values.length}`,
      values,
    );
    return result.rows;
  }

  async findById(id: string): Promise<CommentRow | null> {
    const result = await this.db.query<CommentRow>(
      `${COMMENT_SELECT} WHERE c.id = $1::uuid`,
      [id],
    );
    return result.rows[0] ?? null;
  }

  async mentions(commentIds: string[]): Promise<MentionRow[]> {
    if (commentIds.length === 0) return [];
    const result = await this.db.query<MentionRow>(
      `SELECT cm.comment_id, u.id, u.username, u.display_name, u.avatar_url, u.role
       FROM comment_mentions cm
       JOIN users u ON u.id = cm.user_id
       WHERE cm.comment_id = ANY($1::uuid[])
       ORDER BY u.username`,
      [commentIds],
    );
    return result.rows;
  }

  async resolveUsernames(usernames: string[]): Promise<MentionUserRow[]> {
    if (usernames.length === 0) return [];
    const result = await this.db.query<MentionUserRow>(
      `SELECT id, username
       FROM users
       WHERE username = ANY($1::text[]) AND is_blocked = false`,
      [usernames],
    );
    return result.rows;
  }

  async create(input: {
    markerId: string;
    parentId: string | null;
    authorId: string;
    text: string;
    mentionUserIds: string[];
  }): Promise<string> {
    return this.db.withTransaction(async (client) => {
      const result = await client.query<{ id: string }>(
        `INSERT INTO comments (marker_id, author_id, parent_id, text)
         VALUES ($1::uuid, $2::uuid, $3::uuid, $4)
         RETURNING id`,
        [input.markerId, input.authorId, input.parentId, input.text],
      );
      const commentId = result.rows[0]!.id;
      for (const userId of input.mentionUserIds) {
        await client.query(
          `INSERT INTO comment_mentions (comment_id, user_id)
           VALUES ($1::uuid, $2::uuid)
           ON CONFLICT DO NOTHING`,
          [commentId, userId],
        );
      }
      return commentId;
    });
  }

  async setStatus(
    id: string,
    status: 'published' | 'hidden' | 'deleted',
  ): Promise<void> {
    await this.db.query(
      `UPDATE comments SET status = $2 WHERE id = $1::uuid`,
      [id, status],
    );
  }
}
