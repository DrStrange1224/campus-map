import { describe, expect, it } from 'vitest';
import type { CommentDto, Page } from '@campus-map/shared';
import type { CampusApi } from '../api/types';
import { MAX_COMMENT_LEVELS, loadCommentThread } from './comments';

function comment(id: string, parentId: string | null): CommentDto {
  return {
    id,
    marker_id: 'm1',
    parent_id: parentId,
    author: {
      id: 'u1',
      username: 'anna_k',
      display_name: 'Анна К.',
      avatar_url: null,
      role: 'student',
      is_official: false,
    },
    text: id,
    status: 'published',
    mentions: [],
    replies_count: 0,
    created_at: '2026-01-01T00:00:00.000Z',
  };
}

function page<T>(items: T[]): Page<T> {
  return { items, next_cursor: null };
}

describe('loadCommentThread', () => {
  it('строит дерево ответов до MAX_COMMENT_LEVELS и не уходит глубже', async () => {
    // root → r1 → r2 → r3 (r3 не должен попасть: максимум 3 уровня)
    const byParent: Record<string, CommentDto[]> = {
      root: [comment('r1', 'root')],
      r1: [comment('r2', 'r1')],
      r2: [comment('r3', 'r2')],
    };
    let repliesCalls = 0;
    const api = {
      comments: {
        list: async () => page([comment('root', null)]),
        replies: async (commentId: string) => {
          repliesCalls += 1;
          return page(byParent[commentId] ?? []);
        },
      },
    } as unknown as CampusApi;

    const tree = await loadCommentThread(api, 'm1');
    expect(tree).toHaveLength(1);
    expect(tree[0]!.comment.id).toBe('root');
    expect(tree[0]!.replies[0]!.comment.id).toBe('r1');
    expect(tree[0]!.replies[0]!.replies[0]!.comment.id).toBe('r2');
    expect(tree[0]!.replies[0]!.replies[0]!.replies).toEqual([]);
    expect(repliesCalls).toBe(MAX_COMMENT_LEVELS - 1);
  });
});
