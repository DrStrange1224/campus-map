import { PAGINATION, type CommentDto } from '@campus-map/shared';
import type { CampusApi } from '../api/types';

/** Глубина дерева комментариев: корень + 2 уровня ответов (FR-15: ≥ 2 уровней). */
export const MAX_COMMENT_LEVELS = 3;

export interface CommentNode {
  comment: CommentDto;
  replies: CommentNode[];
}

async function loadReplies(
  api: CampusApi,
  commentId: string,
  depth: number,
): Promise<CommentNode[]> {
  if (depth >= MAX_COMMENT_LEVELS) return [];
  const page = await api.comments.replies(commentId, { limit: PAGINATION.maxLimit });
  return Promise.all(
    page.items.map(async (comment) => ({
      comment,
      replies: await loadReplies(api, comment.id, depth + 1),
    })),
  );
}

/** Загружает дерево комментариев метки с вложенными ответами. */
export async function loadCommentThread(api: CampusApi, markerId: string): Promise<CommentNode[]> {
  const roots = await api.comments.list(markerId, { limit: PAGINATION.maxLimit });
  return Promise.all(
    roots.items.map(async (comment) => ({
      comment,
      replies: await loadReplies(api, comment.id, 1),
    })),
  );
}
