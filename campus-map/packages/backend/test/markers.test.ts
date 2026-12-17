import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import type { Viewer } from '@campus-map/shared';
import type { GeoLookupService } from '../src/modules/geodata/geo-lookup.service';
import type { RealtimeService } from '../src/modules/rt/realtime.service';
import type {
  MarkerListFilter,
  MarkerRow,
  MarkersRepository,
} from '../src/modules/content/markers/markers.repository';
import {
  MarkersService,
  computeExpiresAt,
} from '../src/modules/content/markers/markers.service';
import type { UploadsService } from '../src/modules/content/uploads/uploads.service';

const viewer: Viewer = {
  id: '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e70',
  role: 'student',
  session_id: '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e71',
};

const markerId = '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e72';

function makeRow(overrides: Partial<MarkerRow> = {}): MarkerRow {
  const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  return {
    id: markerId,
    author_id: viewer.id,
    type: 'announcement',
    text: 'Объявление',
    lat: 55.93,
    lon: 37.79,
    status: 'published',
    event_starts_at: null,
    question_deadline: null,
    incident_is_dangerous: null,
    resolved_at: null,
    expires_at: future,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    author_username: 'student',
    author_display_name: 'Студент',
    author_avatar_url: null,
    author_role: 'student',
    likes_count: 0,
    comments_count: 0,
    liked_by_me: false,
    distance_m: null,
    ...overrides,
  };
}

describe('MarkersService', () => {
  function createService() {
    const repo = {
      list: vi.fn(),
      findById: vi.fn(),
      photos: vi.fn().mockResolvedValue([]),
      createMarker: vi.fn().mockResolvedValue(markerId),
      updateMarker: vi.fn().mockResolvedValue(undefined),
      setStatus: vi.fn().mockResolvedValue(undefined),
      setResolved: vi.fn().mockResolvedValue(undefined),
      addLike: vi.fn().mockResolvedValue(1),
      removeLike: vi.fn().mockResolvedValue(0),
      findIdempotency: vi.fn().mockResolvedValue(null),
      saveIdempotency: vi.fn().mockResolvedValue(undefined),
    };
    const uploads = {
      verifyMarkerPhotoKey: vi.fn().mockResolvedValue(undefined),
      photoUrl: vi.fn((key: string) => `/files/${key}`),
    };
    const geo = {
      findBuildingAtPoint: vi.fn().mockResolvedValue('b1'),
    };
    const realtime = {
      publish: vi.fn().mockResolvedValue(undefined),
    };
    const service = new MarkersService(
      repo as unknown as MarkersRepository,
      uploads as unknown as UploadsService,
      geo as unknown as GeoLookupService,
      realtime as unknown as RealtimeService,
    );
    return { repo, uploads, geo, realtime, service };
  }

  it('создаёт метку-событие, проверяет фото и публикует событие', async () => {
    const { repo, uploads, geo, realtime, service } = createService();
    repo.findById.mockResolvedValue(
      makeRow({
        type: 'event',
        event_starts_at: new Date(Date.now() + 2 * 60 * 60 * 1000),
      }),
    );

    const eventStarts = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const dto = await service.create(
      {
        type: 'event',
        text: 'Перенос пары',
        location: { lat: 55.930812, lon: 37.791305 },
        event_starts_at: eventStarts,
        photos: [
          { storage_key: 'marker_photo/2026/12/a.jpg', sort_order: 0 },
        ],
      },
      viewer,
    );

    expect(uploads.verifyMarkerPhotoKey).toHaveBeenCalledWith(
      'marker_photo/2026/12/a.jpg',
    );
    expect(repo.createMarker).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'event',
        question_deadline: null,
        incident_is_dangerous: null,
        photos: [{ storage_key: 'marker_photo/2026/12/a.jpg', sort_order: 0 }],
      }),
    );
    const arg = repo.createMarker.mock.calls[0]![0];
    expect(arg.expires_at.getTime()).toBe(
      new Date(eventStarts).getTime() + 24 * 60 * 60 * 1000,
    );
    expect(geo.findBuildingAtPoint).toHaveBeenCalledWith(55.930812, 37.791305);
    expect(realtime.publish).toHaveBeenCalledWith(
      'marker.created',
      ['map:global', 'map:b1', `marker:${markerId}`, `user:${viewer.id}`],
      dto,
    );
  });

  it('требует обязательные поля по типу и проверяет горизонты', async () => {
    const { service } = createService();
    const location = { lat: 55.93, lon: 37.79 };

    await expect(
      service.create({ type: 'event', text: 'x', location }, viewer),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 422 });

    await expect(
      service.create(
        {
          type: 'event',
          text: 'x',
          location,
          event_starts_at: new Date(Date.now() + 400 * 24 * 60 * 60 * 1000).toISOString(),
        },
        viewer,
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    await expect(
      service.create({ type: 'question', text: 'x', location }, viewer),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    await expect(
      service.create({ type: 'incident', text: 'x', location }, viewer),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('отклоняет метку со ссылкой на незагруженное фото', async () => {
    const { uploads, repo, service } = createService();
    uploads.verifyMarkerPhotoKey.mockRejectedValueOnce(
      new (await import('../src/common/http/app-exception')).AppException(
        'PHOTO_NOT_UPLOADED',
      ),
    );
    await expect(
      service.create(
        {
          type: 'announcement',
          text: 'x',
          location: { lat: 55.93, lon: 37.79 },
          photos: [{ storage_key: 'missing.jpg', sort_order: 0 }],
        },
        viewer,
      ),
    ).rejects.toMatchObject({ code: 'PHOTO_NOT_UPLOADED', status: 422 });
    expect(repo.createMarker).not.toHaveBeenCalled();
  });

  it('возвращает сохранённый ответ при повторе Idempotency-Key', async () => {
    const { repo, service } = createService();
    const cached = { id: markerId, text: 'cached' };
    repo.findIdempotency.mockResolvedValue({
      request_hash: 'different',
      response_body: cached,
    });
    await expect(
      service.create(
        { type: 'announcement', text: 'Привет', location: { lat: 55.93, lon: 37.79 } },
        viewer,
        'key-1',
      ),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(repo.createMarker).not.toHaveBeenCalled();
  });

  it('запрещает менять тип и редактировать чужую метку', async () => {
    const { repo, service } = createService();
    repo.findById.mockResolvedValue(makeRow());
    await expect(
      service.update(markerId, { type: 'event' } as never, viewer),
    ).rejects.toMatchObject({ code: 'TYPE_IMMUTABLE', status: 422 });

    repo.findById.mockResolvedValue(makeRow({ author_id: 'someone-else' }));
    await expect(
      service.update(markerId, { text: 'Новый текст' }, viewer),
    ).rejects.toMatchObject({ code: 'FORBIDDEN_ROLE', status: 403 });
  });

  it('пересчитывает expires_at при правке полей типа', async () => {
    const { repo, service } = createService();
    const oldDeadline = new Date(Date.now() + 24 * 60 * 60 * 1000);
    repo.findById.mockResolvedValue(
      makeRow({ type: 'question', question_deadline: oldDeadline }),
    );
    const newDeadline = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

    await service.update(markerId, { question_deadline: newDeadline }, viewer);
    expect(repo.updateMarker).toHaveBeenCalledWith(
      markerId,
      expect.objectContaining({
        question_deadline: new Date(newDeadline),
        expires_at: new Date(newDeadline),
      }),
    );
  });

  it('показывает скрытые метки только автору и модератору', async () => {
    const { repo, service } = createService();
    const hidden = makeRow({ status: 'hidden' });
    repo.findById.mockResolvedValue(hidden);
    await expect(service.get(markerId, viewer)).resolves.toMatchObject({
      status: 'hidden',
    });

    const other = { ...viewer, id: '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e99' };
    await expect(service.get(markerId, other)).rejects.toMatchObject({
      code: 'MARKER_NOT_FOUND',
      status: 404,
    });

    const moderator = { ...viewer, role: 'moderator' as const };
    await expect(service.get(markerId, moderator)).resolves.toMatchObject({
      status: 'hidden',
    });

    repo.findById.mockResolvedValue(makeRow({ status: 'deleted' }));
    await expect(service.get(markerId, viewer)).rejects.toMatchObject({
      code: 'MARKER_NOT_FOUND',
    });
  });

  it('фильтрует include_hidden только для модератора и пагинирует курсором', async () => {
    const { repo, service } = createService();
    const rows = [
      makeRow({ id: 'id-1', created_at: new Date('2026-12-17T10:00:00Z') }),
      makeRow({ id: 'id-2', created_at: new Date('2026-12-17T09:00:00Z') }),
    ];
    repo.list.mockResolvedValue(rows);

    const page = await service.list(
      { limit: 1, include_hidden: true },
      viewer,
    );
    expect(page.items).toHaveLength(1);
    expect(page.next_cursor).toBeTruthy();
    const filter = repo.list.mock.calls[0]![0] as MarkerListFilter;
    expect(filter.include_hidden).toBe(false);

    await service.list(
      { limit: 1, cursor: page.next_cursor! },
      viewer,
    );
    const nextFilter = repo.list.mock.calls[1]![0] as MarkerListFilter;
    expect(nextFilter.cursor).toEqual({
      kind: 'recent',
      created_at: '2026-12-17T10:00:00.000Z',
      id: 'id-1',
    });
  });

  it('лайкает только неистёкшую опубликованную метку и шлёт событие', async () => {
    const { repo, realtime, service } = createService();
    repo.findById.mockResolvedValue(makeRow());
    const like = await service.like(markerId, viewer);
    expect(like).toEqual({ likes_count: 1, liked_by_me: true });
    expect(realtime.publish).toHaveBeenCalledWith(
      'marker.likes_updated',
      [`marker:${markerId}`],
      { marker_id: markerId, likes_count: 1 },
    );

    repo.findById.mockResolvedValue(
      makeRow({ expires_at: new Date(Date.now() - 1000) }),
    );
    await expect(service.like(markerId, viewer)).rejects.toMatchObject({
      code: 'MARKER_EXPIRED',
      status: 409,
    });
  });

  it('закрывает только вопрос автором или модератором', async () => {
    const { repo, realtime, service } = createService();
    const question = makeRow({ type: 'question' });
    repo.findById
      .mockResolvedValueOnce(question)
      .mockResolvedValueOnce({ ...question, resolved_at: new Date() });
    const resolved = await service.resolve(markerId, viewer);
    expect(resolved.resolved_at).not.toBeNull();
    expect(realtime.publish).toHaveBeenCalledWith(
      'marker.resolved',
      ['map:global', `marker:${markerId}`],
      expect.objectContaining({ marker_id: markerId }),
    );

    repo.findById.mockResolvedValue(makeRow({ type: 'announcement' }));
    await expect(service.resolve(markerId, viewer)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
  });

  it('вычисляет срок жизни по типам', () => {
    const now = new Date('2026-12-17T10:00:00Z');
    const future = new Date('2026-12-18T10:00:00Z');
    expect(
      computeExpiresAt(
        'event',
        {
          event_starts_at: future,
          question_deadline: null,
          incident_is_dangerous: null,
        },
        now,
      ).toISOString(),
    ).toBe('2026-12-19T10:00:00.000Z');
    expect(
      computeExpiresAt(
        'question',
        {
          event_starts_at: null,
          question_deadline: future,
          incident_is_dangerous: null,
        },
        now,
      ).toISOString(),
    ).toBe(future.toISOString());
    expect(
      computeExpiresAt(
        'announcement',
        {
          event_starts_at: null,
          question_deadline: null,
          incident_is_dangerous: null,
        },
        now,
      ).toISOString(),
    ).toBe('2026-12-24T10:00:00.000Z');
  });
});
