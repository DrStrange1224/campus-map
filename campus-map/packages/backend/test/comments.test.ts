import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import type { MarkerDto, Viewer } from '@campus-map/shared';
import type { RealtimeService } from '../src/modules/rt/realtime.service';
import type { MarkersService } from '../src/modules/content/markers/markers.service';
import type {
  CommentRow,
  CommentsRepository,
} from '../src/modules/content/comments/comments.repository';
import {
  CommentsService,
  extractMentions,
} from '../src/modules/content/comments/comments.service';
import type { NotificationsService } from '../src/modules/content/notifications/notifications.service';
import {
  NotificationsService as NotificationsServiceImpl,
} from '../src/modules/content/notifications/notifications.service';
import type {
  NotificationRow,
  NotificationsRepository,
} from '../src/modules/content/notifications/notifications.repository';

const viewer: Viewer = {
  id: '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e70',
  role: 'student',
  session_id: '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e71',
};
const markerId = '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e72';
const commentId = '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e73';

function makeMarker(overrides: Partial<MarkerDto> = {}): MarkerDto {
  return {
    id: markerId,
    type: 'announcement',
    text: 'Текст',
    location: { lat: 55.93, lon: 37.79 },
    status: 'published',
    author: {
      id: viewer.id,
      username: 'student',
      display_name: 'Студент',
      avatar_url: null,
      role: 'student',
      is_official: false,
    },
    photos: [],
    event_starts_at: null,
    question_deadline: null,
    incident_is_dangerous: null,
    resolved_at: null,
    expires_at: new Date(Date.now() + 3600_000).toISOString(),
    is_expired: false,
    likes_count: 0,
    liked_by_me: false,
    comments_count: 0,
    distance_m: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

function makeComment(overrides: Partial<CommentRow> = {}): CommentRow {
  return {
    id: commentId,
    marker_id: markerId,
    parent_id: null,
    author_id: viewer.id,
    text: 'Комментарий',
    status: 'published',
    created_at: new Date('2026-12-17T10:00:00Z'),
    author_username: 'student',
    author_display_name: 'Студент',
    author_avatar_url: null,
    author_role: 'student',
    replies_count: 0,
    ...overrides,
  };
}

describe('extractMentions', () => {
  it('извлекает уникальные usernames в нижнем регистре', () => {
    expect(
      extractMentions('@Ivan_P привет, @ivan_p и @student.one, email a@b.ru'),
    ).toEqual(['ivan_p', 'student.one']);
  });
});

describe('CommentsService', () => {
  function createService() {
    const repo = {
      list: vi.fn(),
      findById: vi.fn(),
      mentions: vi.fn().mockResolvedValue([]),
      resolveUsernames: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockResolvedValue(commentId),
      setStatus: vi.fn().mockResolvedValue(undefined),
    };
    const markers = { get: vi.fn().mockResolvedValue(makeMarker()) };
    const notifications = { notify: vi.fn().mockResolvedValue({ id: 'n1' }) };
    const realtime = { publish: vi.fn().mockResolvedValue(undefined) };
    const service = new CommentsService(
      repo as unknown as CommentsRepository,
      markers as unknown as MarkersService,
      notifications as unknown as NotificationsService,
      realtime as unknown as RealtimeService,
    );
    return { repo, markers, notifications, realtime, service };
  }

  it('создаёт комментарий, уведомляет упомянутых и родителя', async () => {
    const { repo, notifications, realtime, service } = createService();
    repo.findById
      .mockResolvedValueOnce(
        makeComment({ id: 'parent-id', author_id: 'parent-author' }),
      )
      .mockResolvedValueOnce(makeComment());
    repo.resolveUsernames.mockResolvedValue([
      { id: 'mentioned-1', username: 'ivan_p' },
      { id: viewer.id, username: 'student' },
    ]);

    const dto = await service.create(
      markerId,
      { text: 'Привет @ivan_p и @student', parent_id: 'parent-id' },
      viewer,
    );

    expect(repo.resolveUsernames).toHaveBeenCalledWith(['ivan_p', 'student']);
    expect(repo.create).toHaveBeenCalledWith({
      markerId,
      parentId: 'parent-id',
      authorId: viewer.id,
      text: 'Привет @ivan_p и @student',
      mentionUserIds: ['mentioned-1', viewer.id],
    });
    expect(dto.id).toBe(commentId);
    expect(realtime.publish).toHaveBeenCalledWith(
      'comment.created',
      [`marker:${markerId}`],
      dto,
    );
    expect(notifications.notify).toHaveBeenCalledWith({
      userId: 'mentioned-1',
      actorId: viewer.id,
      type: 'mention',
      markerId,
      commentId,
    });
    expect(realtime.publish).toHaveBeenCalledWith(
      'notification.mention',
      ['user:mentioned-1'],
      { id: 'n1' },
    );
    expect(notifications.notify).toHaveBeenCalledWith({
      userId: 'parent-author',
      actorId: viewer.id,
      type: 'reply',
      markerId,
      commentId,
    });
  });

  it('отклоняет parent из другой метки, более 5 упоминаний и истёкшую метку', async () => {
    const { repo, markers, service } = createService();
    repo.findById.mockResolvedValue(
      makeComment({ marker_id: 'other-marker' }),
    );
    await expect(
      service.create(markerId, { text: 'x', parent_id: 'parent' }, viewer),
    ).rejects.toMatchObject({ code: 'PARENT_MARKER_MISMATCH', status: 422 });

    await expect(
      service.create(
        markerId,
        { text: '@a_1 @b_2 @c_3 @d_4 @e_5 @f_6' },
        viewer,
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 422 });

    markers.get.mockResolvedValue(makeMarker({ is_expired: true }));
    await expect(
      service.create(markerId, { text: 'Поздно' }, viewer),
    ).rejects.toMatchObject({ code: 'MARKER_EXPIRED', status: 409 });
  });

  it('пагинирует корневые комментарии и отдаёт упоминания', async () => {
    const { repo, service } = createService();
    repo.list.mockResolvedValue([
      makeComment({ id: 'c1', created_at: '2026-12-17T10:00:00Z' }),
      makeComment({ id: 'c2', created_at: '2026-12-17T10:01:00Z' }),
    ]);
    repo.mentions.mockResolvedValue([
      {
        comment_id: 'c1',
        id: 'u1',
        username: 'ivan_p',
        display_name: 'Иван',
        avatar_url: null,
        role: 'official',
      },
    ]);

    const page = await service.list(markerId, { limit: 1 }, viewer);
    expect(page.items).toHaveLength(1);
    expect(page.items[0]!.mentions[0]).toMatchObject({
      username: 'ivan_p',
      is_official: true,
    });
    expect(page.next_cursor).toBeTruthy();
  });

  it('мягко удаляет комментарий автором или модератором', async () => {
    const { repo, realtime, service } = createService();
    repo.findById.mockResolvedValue(makeComment());

    await service.remove(commentId, viewer);
    expect(repo.setStatus).toHaveBeenCalledWith(commentId, 'deleted');
    expect(realtime.publish).toHaveBeenCalledWith(
      'comment.hidden',
      [`marker:${markerId}`],
      { comment_id: commentId, marker_id: markerId },
    );

    repo.findById.mockResolvedValue(
      makeComment({ author_id: 'someone-else' }),
    );
    await expect(service.remove(commentId, viewer)).rejects.toMatchObject({
      code: 'FORBIDDEN_ROLE',
      status: 403,
    });

    await expect(
      service.remove(commentId, { ...viewer, role: 'moderator' }),
    ).resolves.toBeUndefined();
  });
});

describe('NotificationsService', () => {
  function makeNotificationRow(
    overrides: Partial<NotificationRow> = {},
  ): NotificationRow {
    return {
      id: 'n1',
      user_id: viewer.id,
      actor_id: 'actor-id',
      type: 'mention',
      marker_id: markerId,
      comment_id: commentId,
      is_read: false,
      created_at: new Date('2026-12-17T10:00:00Z'),
      actor_username: 'ivan_p',
      actor_display_name: 'Иван',
      actor_avatar_url: null,
      actor_role: 'official',
      ...overrides,
    };
  }

  it('возвращает уведомления с курсором и актором', async () => {
    const repo = {
      list: vi.fn().mockResolvedValue([makeNotificationRow()]),
      markRead: vi.fn(),
      markAllRead: vi.fn(),
    };
    const service = new NotificationsServiceImpl(
      repo as unknown as NotificationsRepository,
    );
    const page = await service.list({ unread_only: true }, viewer);
    expect(repo.list).toHaveBeenCalledWith(
      expect.objectContaining({ userId: viewer.id, unreadOnly: true }),
    );
    expect(page.items[0]).toMatchObject({
      type: 'mention',
      is_read: false,
      actor: { username: 'ivan_p', is_official: true },
    });
  });

  it('отмечает прочитанным и возвращает 404 для чужого уведомления', async () => {
    const repo = {
      markRead: vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false),
      markAllRead: vi.fn().mockResolvedValue(undefined),
    };
    const service = new NotificationsServiceImpl(
      repo as unknown as NotificationsRepository,
    );
    await expect(service.markRead('n1', viewer)).resolves.toBeUndefined();
    await expect(service.markRead('n2', viewer)).rejects.toMatchObject({
      status: 404,
    });
    await service.markAllRead(viewer);
    expect(repo.markAllRead).toHaveBeenCalledWith(viewer.id);
  });
});
