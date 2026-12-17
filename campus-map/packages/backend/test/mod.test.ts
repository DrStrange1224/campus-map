import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import type { MarkerDto, Viewer } from '@campus-map/shared';
import type { RealtimeService } from '../src/modules/rt/realtime.service';
import type { CommentsService } from '../src/modules/content/comments/comments.service';
import type { MarkersService } from '../src/modules/content/markers/markers.service';
import type {
  ActionRow,
  ModerationRepository,
} from '../src/modules/mod/moderation.repository';
import { ModerationService } from '../src/modules/mod/moderation.service';
import type {
  ReportRow,
  ReportsRepository,
} from '../src/modules/mod/reports.repository';
import { ReportsService } from '../src/modules/mod/reports.service';

const viewer: Viewer = {
  id: '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e70',
  role: 'student',
  session_id: '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e71',
};
const moderator: Viewer = { ...viewer, role: 'moderator' };
const markerId = '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e72';
const commentId = '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e73';
const reportId = '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e74';

function makeMarker(overrides: Partial<MarkerDto> = {}): MarkerDto {
  return {
    id: markerId,
    type: 'announcement',
    text: 'Текст метки',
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

function makeReportRow(overrides: Partial<ReportRow> = {}): ReportRow {
  return {
    id: reportId,
    reporter_id: viewer.id,
    marker_id: markerId,
    comment_id: null,
    reason: 'spam',
    status: 'pending',
    created_at: new Date('2026-12-17T10:00:00Z'),
    reporter_username: 'student',
    reporter_display_name: 'Студент',
    reporter_avatar_url: null,
    reporter_role: 'student',
    ...overrides,
  };
}

function makeActionRow(overrides: Partial<ActionRow> = {}): ActionRow {
  return {
    id: 'action-1',
    moderator_id: moderator.id,
    report_id: reportId,
    target_type: 'marker',
    target_id: markerId,
    action: 'hide',
    reason: 'Нарушение',
    created_at: new Date('2026-12-17T10:00:00Z'),
    moderator_username: 'mod',
    moderator_display_name: 'Модератор',
    moderator_avatar_url: null,
    moderator_role: 'moderator',
    ...overrides,
  };
}

describe('ReportsService', () => {
  function createService() {
    const repo = {
      create: vi.fn(),
      findById: vi.fn(),
      findDuplicate: vi.fn().mockResolvedValue(null),
      countPendingForTarget: vi.fn().mockResolvedValue(1),
      list: vi.fn(),
      updateStatus: vi.fn().mockResolvedValue(true),
    };
    const markers = {
      get: vi.fn().mockResolvedValue(makeMarker()),
      moderationPreview: vi.fn().mockResolvedValue('Текст метки'),
      moderationStatus: vi.fn().mockResolvedValue(undefined),
    };
    const comments = {
      getPublishedForReport: vi.fn().mockResolvedValue({
        comment: { id: commentId, marker_id: markerId, text: 'Коммент', status: 'published' },
        marker: makeMarker(),
      }),
      moderationPreview: vi.fn().mockResolvedValue('Коммент'),
      moderationStatus: vi.fn().mockResolvedValue(undefined),
    };
    const service = new ReportsService(
      repo as unknown as ReportsRepository,
      markers as unknown as MarkersService,
      comments as unknown as CommentsService,
    );
    return { repo, markers, comments, service };
  }

  it('создаёт жалобу на метку и возвращает предпросмотр цели', async () => {
    const { repo, service } = createService();
    repo.create.mockResolvedValue(makeReportRow());

    const dto = await service.create({ marker_id: markerId, reason: 'spam' }, viewer);
    expect(repo.create).toHaveBeenCalledWith({
      reporterId: viewer.id,
      markerId,
      commentId: null,
      reason: 'spam',
    });
    expect(dto).toMatchObject({
      id: reportId,
      reason: 'spam',
      status: 'pending',
      target: { type: 'marker', id: markerId, preview: 'Текст метки' },
      reporter: { username: 'student', is_official: false },
    });
  });

  it('отклоняет повторную жалобу, истёкшую метку и неверную цель', async () => {
    const { repo, markers, service } = createService();
    repo.findDuplicate.mockResolvedValue(makeReportRow());
    await expect(
      service.create({ marker_id: markerId, reason: 'spam' }, viewer),
    ).rejects.toMatchObject({ code: 'ALREADY_REPORTED', status: 409 });

    repo.findDuplicate.mockResolvedValue(null);
    markers.get.mockResolvedValue(makeMarker({ is_expired: true }));
    await expect(
      service.create({ marker_id: markerId, reason: 'spam' }, viewer),
    ).rejects.toMatchObject({ code: 'MARKER_EXPIRED', status: 409 });

    await expect(
      service.create(
        { marker_id: markerId, comment_id: commentId, reason: 'spam' },
        viewer,
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('автоматически скрывает метку и комментарий при 3+ жалобах', async () => {
    const { repo, markers, comments, service } = createService();
    repo.countPendingForTarget.mockResolvedValue(3);
    repo.create.mockResolvedValue(makeReportRow());
    await service.create({ marker_id: markerId, reason: 'abuse' }, viewer);
    expect(markers.moderationStatus).toHaveBeenCalledWith(
      markerId,
      'hidden',
      'auto_reports',
    );

    repo.create.mockResolvedValue(
      makeReportRow({ marker_id: null, comment_id: commentId }),
    );
    await service.create({ comment_id: commentId, reason: 'abuse' }, viewer);
    expect(comments.moderationStatus).toHaveBeenCalledWith(commentId, 'hidden');
  });

  it('отдаёт очередь только модератору и фильтрует по статусу', async () => {
    const { repo, service } = createService();
    repo.list.mockResolvedValue([makeReportRow()]);

    await expect(service.queue({}, viewer)).rejects.toMatchObject({
      code: 'FORBIDDEN_ROLE',
      status: 403,
    });

    const page = await service.queue({}, moderator);
    expect(repo.list).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'pending', limit: 20 }),
    );
    expect(page.items).toHaveLength(1);
    expect(page.items[0]!.target.preview).toBe('Текст метки');

    await service.queue({ status: 'resolved' }, moderator);
    expect(repo.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'resolved' }),
    );
  });
});

describe('ModerationService', () => {
  function createService() {
    const repo = {
      createAction: vi.fn().mockResolvedValue(makeActionRow()),
      list: vi.fn(),
      setUserBlocked: vi.fn().mockResolvedValue(true),
      resolvePendingReportsForUser: vi.fn().mockResolvedValue(undefined),
    };
    const reports = {
      findById: vi.fn().mockResolvedValue(makeReportRow()),
      updateStatus: vi.fn().mockResolvedValue(true),
    };
    const markers = {
      lookupRaw: vi.fn().mockResolvedValue({ status: 'published' }),
      moderationStatus: vi.fn().mockResolvedValue(undefined),
    };
    const comments = {
      lookupRaw: vi.fn().mockResolvedValue({ status: 'published', marker_id: markerId }),
      moderationStatus: vi.fn().mockResolvedValue(undefined),
    };
    const realtime = { publish: vi.fn().mockResolvedValue(undefined) };
    const service = new ModerationService(
      repo as unknown as ModerationRepository,
      reports as unknown as ReportsRepository,
      markers as unknown as MarkersService,
      comments as unknown as CommentsService,
      realtime as unknown as RealtimeService,
    );
    return { repo, reports, markers, comments, realtime, service };
  }

  it('скрывает метку, закрывает жалобу и пишет аудит', async () => {
    const { repo, reports, markers, service } = createService();
    const dto = await service.apply(
      {
        report_id: reportId,
        target_type: 'marker',
        target_id: markerId,
        action: 'hide',
        reason: 'Недостоверно',
      },
      moderator,
    );
    expect(markers.moderationStatus).toHaveBeenCalledWith(
      markerId,
      'hidden',
      'moderation',
    );
    expect(reports.updateStatus).toHaveBeenCalledWith(reportId, 'resolved');
    expect(repo.createAction).toHaveBeenCalledWith({
      moderatorId: moderator.id,
      reportId,
      targetType: 'marker',
      targetId: markerId,
      action: 'hide',
      reason: 'Недостоверно',
    });
    expect(dto).toMatchObject({
      action: 'hide',
      moderator: { username: 'mod', is_official: false },
    });
  });

  it('одобряет жалобу и возвращает скрытый контент', async () => {
    const { reports, markers, service } = createService();
    markers.lookupRaw.mockResolvedValue({ status: 'hidden' });
    await service.apply(
      {
        report_id: reportId,
        target_type: 'marker',
        target_id: markerId,
        action: 'approve',
        reason: 'Всё в порядке',
      },
      moderator,
    );
    expect(markers.moderationStatus).toHaveBeenCalledWith(markerId, 'published');
    expect(reports.updateStatus).toHaveBeenCalledWith(reportId, 'rejected');
  });

  it('блокирует пользователя, отзывает сессии и шлёт событие', async () => {
    const { repo, realtime, service } = createService();
    await service.apply(
      {
        target_type: 'user',
        target_id: viewer.id,
        action: 'block',
        reason: 'Спам',
      },
      moderator,
    );
    expect(repo.setUserBlocked).toHaveBeenCalledWith(viewer.id, true);
    expect(repo.resolvePendingReportsForUser).toHaveBeenCalledWith(viewer.id);
    expect(realtime.publish).toHaveBeenCalledWith(
      'user.blocked',
      [`user:${viewer.id}`],
      { user_id: viewer.id },
    );
  });

  it('проверяет роль и совместимость действия с целью', async () => {
    const { service } = createService();
    await expect(
      service.apply(
        {
          target_type: 'marker',
          target_id: markerId,
          action: 'hide',
          reason: 'x',
        },
        viewer,
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN_ROLE', status: 403 });

    await expect(
      service.apply(
        {
          target_type: 'marker',
          target_id: markerId,
          action: 'block',
          reason: 'x',
        },
        moderator,
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 422 });
  });

  it('отдаёт историю действий с курсором только модератору', async () => {
    const { repo, service } = createService();
    repo.list.mockResolvedValue([
      makeActionRow({ id: 'a1' }),
      makeActionRow({ id: 'a2' }),
    ]);
    const page = await service.history({ limit: 1 }, moderator);
    expect(page.items).toHaveLength(1);
    expect(page.next_cursor).toBeTruthy();

    await expect(service.history({}, viewer)).rejects.toMatchObject({
      code: 'FORBIDDEN_ROLE',
    });
  });
});
