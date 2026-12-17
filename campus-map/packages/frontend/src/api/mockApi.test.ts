import type {
  BuildingDto,
  MarkerDto,
  MarkerType,
  MeDto,
  RealtimeEventMessage,
  ReportDto,
} from '@campus-map/shared';
import {
  AUTH_POLICY,
  MODERATION_POLICY,
  PAGINATION,
  userRoom,
} from '@campus-map/shared';
import { describe, expect, it, vi } from 'vitest';
import type { RealtimeStatus } from './types';
import { ApiError } from './errors';
import { MockCampusApi } from './mockApi';
import { MOCK_IDS } from './mockData';

const PASSWORD = 'demo1234';

async function expectApiError(promise: Promise<unknown>, code: string): Promise<ApiError> {
  try {
    await promise;
  } catch (err) {
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe(code);
    return err as ApiError;
  }
  throw new Error(`Ожидалась ошибка ${code}, но запрос завершился успешно`);
}

async function loginAs(api: MockCampusApi, username: string, password = PASSWORD) {
  const auth = await api.auth.login({ username, password });
  return auth;
}

const FUTURE_EVENT = new Date(Date.now() + 2 * 86_400_000).toISOString();
const FUTURE_DEADLINE = new Date(Date.now() + 2 * 86_400_000).toISOString();

describe('MockCampusApi: аутентификация', () => {
  it('регистрирует пользователя, нормализует username и выдаёт токены', async () => {
    const api = new MockCampusApi();
    const auth = await api.auth.register({
      username: '  New_User ',
      password: 'strong-pass-1',
      display_name: 'Новый Студент',
    });
    expect(auth.user.username).toBe('new_user');
    expect(auth.user.role).toBe('student');
    expect(auth.user.display_name).toBe('Новый Студент');
    expect(auth.token_type).toBe('Bearer');
    expect(auth.refresh_token).toBeTruthy();

    const me = await api.users.me();
    expect(me.id).toBe(auth.user.id);

    await expectApiError(
      api.auth.register({ username: 'new_user', password: 'strong-pass-1' }),
      'USERNAME_TAKEN',
    );
  });

  it('валидирует username, пароль и отображаемое имя при регистрации', async () => {
    const api = new MockCampusApi();
    const err = await expectApiError(
      api.auth.register({ username: 'x', password: 'short', display_name: 'a'.repeat(51) }),
      'VALIDATION_ERROR',
    );
    const fields = err.fields.map((f) => f.field);
    expect(fields).toContain('username');
    expect(fields).toContain('password');
    expect(fields).toContain('display_name');

    const weak = await expectApiError(
      api.auth.register({ username: 'valid_name', password: 'valid_name' }),
      'VALIDATION_ERROR',
    );
    expect(weak.fields[0]?.code).toBe('EQUALS_USERNAME');
  });

  it('блокирует вход после maxFailedLogins неудачных попыток', async () => {
    const api = new MockCampusApi();
    for (let i = 1; i < AUTH_POLICY.maxFailedLogins; i += 1) {
      await expectApiError(
        api.auth.login({ username: 'ivan_p', password: 'wrong-pass' }),
        'INVALID_CREDENTIALS',
      );
    }
    const locked = await expectApiError(
      api.auth.login({ username: 'ivan_p', password: 'wrong-pass' }),
      'ACCOUNT_LOCKED',
    );
    expect(locked.retryAfterSeconds).toBe(AUTH_POLICY.lockDurationMinutes * 60);

    // Даже с верным паролем вход заблокирован, пока идёт окно блокировки.
    await expectApiError(
      api.auth.login({ username: 'ivan_p', password: PASSWORD }),
      'ACCOUNT_LOCKED',
    );
  });

  it('refresh ротирует токены, а старый refresh становится недействительным', async () => {
    const api = new MockCampusApi();
    const auth = await loginAs(api, 'ivan_p');
    const refreshed = await api.auth.refresh(auth.refresh_token);
    expect(refreshed.refresh_token).not.toBe(auth.refresh_token);
    expect(refreshed.access_token).not.toBe(auth.access_token);
    await expectApiError(api.auth.refresh(auth.refresh_token), 'REFRESH_TOKEN_INVALID');
  });

  it('logout завершает сессию и отзывает refresh-токен', async () => {
    const api = new MockCampusApi();
    const auth = await loginAs(api, 'ivan_p');
    await api.auth.logout(auth.refresh_token);
    await expectApiError(api.users.me(), 'TOKEN_INVALID');
    await expectApiError(api.auth.refresh(auth.refresh_token), 'REFRESH_TOKEN_INVALID');
  });

  it('смена пароля проверяет текущий пароль, отзывает другие сессии и меняет пароль', async () => {
    const api = new MockCampusApi();
    const first = await loginAs(api, 'ivan_p');
    const current = await loginAs(api, 'ivan_p');

    await expectApiError(
      api.auth.changePassword({ current_password: 'wrong-current', new_password: 'new-pass-123' }),
      'INVALID_CREDENTIALS',
    );
    await expectApiError(
      api.auth.changePassword({ current_password: PASSWORD, new_password: 'short' }),
      'WEAK_PASSWORD',
    );

    await api.auth.changePassword({
      current_password: PASSWORD,
      new_password: 'new-pass-123',
    });

    // Текущая сессия жива, остальные refresh-токены отозваны.
    expect((await api.users.me()).username).toBe('ivan_p');
    await expectApiError(api.auth.refresh(first.refresh_token), 'REFRESH_TOKEN_INVALID');

    await api.auth.logout(current.refresh_token);
    await expectApiError(api.auth.login({ username: 'ivan_p', password: PASSWORD }), 'INVALID_CREDENTIALS');
    const relogged = await loginAs(api, 'ivan_p', 'new-pass-123');
    expect(relogged.user.username).toBe('ivan_p');
  });
});

describe('MockCampusApi: профиль и демо-роли', () => {
  it('обновляет профиль и учитывает приватность в публичном профиле', async () => {
    const api = new MockCampusApi();
    const auth = await loginAs(api, 'ivan_p');
    const updated = await api.users.updateMe({
      display_name: '  Иван П.  ',
      faculty: 'ФКН',
      course: 3,
      privacy_settings: { show_faculty: true, show_course: false, show_activity: true },
    });
    expect(updated.display_name).toBe('Иван П.');
    expect(updated.faculty).toBe('ФКН');
    expect(updated.course).toBe(3);

    const profile = await api.users.publicProfile(auth.user.id);
    expect(profile.faculty).toBe('ФКН');
    expect(profile.course).toBeNull();
    expect(profile.last_seen_at).not.toBeNull();

    await expectApiError(api.users.updateMe({ course: 9 }), 'VALIDATION_ERROR');
    await expectApiError(api.users.updateMe({ display_name: '' }), 'VALIDATION_ERROR');
  });

  it('demo.setRole меняет роль и флаг официального представителя', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'ivan_p');
    const official = await api.demo.setRole('official');
    expect(official.role).toBe('official');
    expect(official.is_official).toBe(true);
    const moderator = await api.demo.setRole('moderator');
    expect(moderator.role).toBe('moderator');
    expect(moderator.is_official).toBe(false);
    expect((await api.users.me()).role).toBe('moderator');
  });
});

describe('MockCampusApi: гео и поиск', () => {
  it('возвращает корпуса, этажи и аудитории; у стадиона нет этажей', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'ivan_p');
    const buildings: BuildingDto[] = await api.geo.buildings();
    expect(buildings.length).toBeGreaterThanOrEqual(5);

    const stadium = buildings.find((b) => b.id === MOCK_IDS.buildings.stadium);
    expect(stadium).toBeTruthy();
    expect(stadium?.floors_count).toBe(0);
    expect(await api.geo.floors(MOCK_IDS.buildings.stadium)).toEqual([]);

    const floorsA = await api.geo.floors(MOCK_IDS.buildings.a);
    expect(floorsA.length).toBeGreaterThan(1);
    expect(floorsA[0]!.plan_url).toBeTruthy();
    const rooms = await api.geo.rooms(floorsA[0]!.id);
    expect(rooms.length).toBeGreaterThan(0);
    expect(rooms[0]!.number).toBeTruthy();

    // У общежития есть этаж без плана (FR-20: «план недоступен»).
    const dormFloors = await api.geo.floors(MOCK_IDS.buildings.dorm);
    expect(dormFloors.some((f) => f.plan_url === null)).toBe(true);
  });

  it('ищет корпуса и аудитории по номеру, отсекая слишком короткие запросы', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'ivan_p');
    await expectApiError(api.geo.search({ q: 'би' }), 'VALIDATION_ERROR');

    const rooms = await api.geo.search({ q: '305' });
    expect(rooms.items.some((r) => r.kind === 'room')).toBe(true);

    const buildings = await api.geo.search({ q: 'библиотек' });
    expect(buildings.items.some((r) => r.kind === 'building')).toBe(true);
  });
});

describe('MockCampusApi: метки', () => {
  it('валидирует обязательные поля по типу метки', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'ivan_p');
    const location = { lat: 55.9305, lon: 37.789 };

    const evt = await expectApiError(
      api.markers.create(
        { type: 'event', text: 'Событие', location, event_starts_at: '2020-01-01T00:00:00.000Z' },
        'k-event-1',
      ),
      'VALIDATION_ERROR',
    );
    expect(evt.fields.map((f) => f.field)).toContain('event_starts_at');

    const question = await expectApiError(
      api.markers.create({ type: 'question', text: 'Вопрос?', location }, 'k-q-1'),
      'VALIDATION_ERROR',
    );
    expect(question.fields.map((f) => f.field)).toContain('question_deadline');

    const incident = await expectApiError(
      api.markers.create({ type: 'incident', text: 'Происшествие', location }, 'k-i-1'),
      'VALIDATION_ERROR',
    );
    expect(incident.fields.map((f) => f.field)).toContain('incident_is_dangerous');

    const emptyText = await expectApiError(
      api.markers.create({ type: 'announcement', text: '   ', location }, 'k-a-0'),
      'VALIDATION_ERROR',
    );
    expect(emptyText.fields.map((f) => f.field)).toContain('text');

    const created = await api.markers.create(
      { type: 'event', text: 'Лекция', location, event_starts_at: FUTURE_EVENT },
      'k-event-2',
    );
    expect(created.type).toBe('event');
    expect(created.author.id).toBe(MOCK_IDS.users.me);
    expect(created.status).toBe('published');
  });

  it('поддерживает идемпотентность создания по ключу', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'ivan_p');
    const cmd = {
      type: 'question' as const,
      text: 'Где консультация?',
      location: { lat: 55.9305, lon: 37.789 },
      question_deadline: FUTURE_DEADLINE,
    };
    const first = await api.markers.create(cmd, 'same-key');
    const second = await api.markers.create(cmd, 'same-key');
    const third = await api.markers.create(cmd, 'other-key');
    expect(second.id).toBe(first.id);
    expect(third.id).not.toBe(first.id);
  });

  it('фильтрует метки по near/radius/type и сортирует', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'ivan_p');
    const all = await api.markers.list({ near: '55.9305,37.789', radius: 1000, limit: 100 });
    expect(all.items.length).toBeGreaterThan(3);
    expect(all.items.every((m) => m.distance_m !== null)).toBe(true);

    const onlyEvents = await api.markers.list({
      near: '55.9305,37.789',
      radius: 1000,
      type: 'event',
      limit: 100,
    });
    expect(onlyEvents.items.length).toBeGreaterThan(0);
    expect(onlyEvents.items.every((m) => m.type === 'event')).toBe(true);

    const narrow = await api.markers.list({
      near: '55.9305,37.789',
      radius: 100,
      limit: 100,
    });
    for (const marker of narrow.items) {
      expect(marker.distance_m).toBeLessThanOrEqual(100);
    }

    const byDistance = await api.markers.list({
      near: '55.9305,37.789',
      radius: 1000,
      sort: 'distance',
      limit: 100,
    });
    const distances = byDistance.items.map((m) => m.distance_m ?? Infinity);
    expect([...distances].sort((a, b) => a - b)).toEqual(distances);

    const byTop = await api.markers.list({
      near: '55.9305,37.789',
      radius: 1000,
      sort: 'top',
      limit: 5,
    });
    const likes = byTop.items.map((m) => m.likes_count);
    expect([...likes].sort((a, b) => b - a)).toEqual(likes);

    await expectApiError(
      api.markers.list({ near: '55.9305,37.789', radius: 777 as never }),
      'VALIDATION_ERROR',
    );
    await expectApiError(
      api.markers.list({ near: '55.9305,37.789', bbox: '55,37,56,38' }),
      'VALIDATION_ERROR',
    );
    await expectApiError(api.markers.list({ sort: 'distance' }), 'VALIDATION_ERROR');
  });

  it('лайк/анлайк и лайк идемпотентны, отметка «решён» доступна только для вопроса', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'ivan_p');
    const marker = await api.markers.get(MOCK_IDS.markers.concert);
    const liked = await api.markers.like(marker.id);
    expect(liked.liked_by_me).toBe(true);
    expect(liked.likes_count).toBe(marker.likes_count + 1);
    const likedAgain = await api.markers.like(marker.id);
    expect(likedAgain.likes_count).toBe(liked.likes_count);
    const unliked = await api.markers.unlike(marker.id);
    expect(unliked.liked_by_me).toBe(false);
    expect(unliked.likes_count).toBe(marker.likes_count);

    await expectApiError(api.markers.resolve(marker.id), 'VALIDATION_ERROR');
    const question = await api.markers.get(MOCK_IDS.markers.studyGroup);
    await expectApiError(api.markers.resolve(question.id), 'FORBIDDEN_ROLE');

    const own = await api.markers.create(
      {
        type: 'question',
        text: 'Мой вопрос',
        location: { lat: 55.931, lon: 37.788 },
        question_deadline: FUTURE_DEADLINE,
      },
      'q-resolve',
    );
    const resolved = await api.markers.resolve(own.id);
    expect(resolved.resolved_at).toBeTruthy();
  });

  it('обновлять и удалять метку может только автор или модератор', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'ivan_p');
    await expectApiError(api.markers.update(MOCK_IDS.markers.concert, { text: 'Взлом' }), 'FORBIDDEN_ROLE');
    await expectApiError(api.markers.remove(MOCK_IDS.markers.concert), 'FORBIDDEN_ROLE');

    const own = await api.markers.create(
      { type: 'announcement', text: 'Черновик', location: { lat: 55.9305, lon: 37.789 } },
      'a-edit',
    );
    const updated = await api.markers.update(own.id, { text: 'Обновлённый текст' });
    expect(updated.text).toBe('Обновлённый текст');
    await api.markers.remove(own.id);
    await expectApiError(api.markers.get(own.id), 'MARKER_NOT_FOUND');
  });
});

describe('MockCampusApi: комментарии и уведомления', () => {
  it('создаёт комментарий и ответ, проверяет принадлежность родителя той же метке', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'ivan_p');
    const rootId = 'k0000000-0000-4000-8000-000000000001';

    const root = await api.comments.create(MOCK_IDS.markers.concert, { text: 'Приду с друзьями' });
    expect(root.parent_id).toBeNull();
    expect(root.author.id).toBe(MOCK_IDS.users.me);

    const reply = await api.comments.create(MOCK_IDS.markers.concert, {
      text: 'Отлично!',
      parent_id: rootId,
    });
    expect(reply.parent_id).toBe(rootId);

    const page = await api.comments.replies(rootId, { limit: 100 });
    expect(page.items.some((c) => c.id === reply.id)).toBe(true);

    await expectApiError(
      api.comments.create(MOCK_IDS.markers.studyGroup, { text: 'Чужой ответ', parent_id: rootId }),
      'PARENT_MARKER_MISMATCH',
    );
    await expectApiError(api.comments.create(MOCK_IDS.markers.concert, { text: '' }), 'VALIDATION_ERROR');
  });

  it('упоминание через @username создаёт уведомление адресату', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'ivan_p');
    const comment = await api.comments.create(MOCK_IDS.markers.concert, {
      text: 'Привет, @anna_k!',
    });
    expect(comment.mentions.map((u) => u.username)).toEqual(['anna_k']);

    await api.auth.logout(api.session.getAuth()!.refresh_token);
    await loginAs(api, 'anna_k');
    const notifications = await api.notifications.list({ limit: 100 });
    const mention = notifications.items.find(
      (n) => n.type === 'mention' && n.comment_id === comment.id,
    );
    expect(mention).toBeTruthy();
    expect(mention?.actor?.username).toBe('ivan_p');
    expect(mention?.is_read).toBe(false);
  });

  it('отмечает одно или все уведомления прочитанными', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'ivan_p');
    const before = await api.notifications.list({ limit: 100 });
    const unread = before.items.filter((n) => !n.is_read);
    expect(unread.length).toBeGreaterThan(1);

    await api.notifications.markRead(unread[0]!.id);
    const afterOne = await api.notifications.list({ limit: 100 });
    expect(afterOne.items.find((n) => n.id === unread[0]!.id)?.is_read).toBe(true);

    await api.notifications.markAllRead();
    const afterAll = await api.notifications.list({ limit: 100 });
    expect(afterAll.items.every((n) => n.is_read)).toBe(true);
  });
});

describe('MockCampusApi: жалобы, модерация и аудит (FR-17, FR-18)', () => {
  it('блокирует повторную жалобу пользователя на тот же объект', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'petya_m');
    // В seed уже есть pending-жалоба petya_m на glass.
    await expectApiError(
      api.reports.create({ marker_id: MOCK_IDS.markers.glass, reason: 'spam' }),
      'ALREADY_REPORTED',
    );
    await expectApiError(
      api.reports.create({ marker_id: MOCK_IDS.markers.concert, reason: 'bad' as never }),
      'VALIDATION_ERROR',
    );
    await expectApiError(api.reports.create({ reason: 'spam' }), 'BAD_REQUEST');

    const fresh = await api.reports.create({
      marker_id: MOCK_IDS.markers.libraryHours,
      reason: 'misinformation',
    });
    expect(fresh.status).toBe('pending');
    expect(fresh.target.preview).toContain('Библиотека');
  });

  it('после 3 жалоб объект автоматически скрывается и попадает в очередь модерации', async () => {
    const api = new MockCampusApi();
    const target = MOCK_IDS.markers.libraryHours;

    await loginAs(api, 'ivan_p');
    await api.reports.create({ marker_id: target, reason: 'spam' });
    const duplicate = await expectApiError(
      api.reports.create({ marker_id: target, reason: 'abuse' }),
      'ALREADY_REPORTED',
    );
    expect(duplicate.code).toBe('ALREADY_REPORTED');
    // После 1 жалобы метка ещё видна.
    await expect(api.markers.get(target)).resolves.toMatchObject({ id: target });

    await api.auth.logout(api.session.getAuth()!.refresh_token);
    await loginAs(api, 'anna_k');
    await api.reports.create({ marker_id: target, reason: 'abuse' });
    await expect(api.markers.get(target)).resolves.toMatchObject({ id: target });

    await api.auth.logout(api.session.getAuth()!.refresh_token);
    await loginAs(api, 'petya_m');
    await api.reports.create({ marker_id: target, reason: 'misinformation' });

    expect(MODERATION_POLICY.autoHideReportThreshold).toBe(3);
    // Для обычного пользователя метка скрыта (не автор).
    await expectApiError(api.markers.get(target), 'MARKER_NOT_FOUND');
    const visible = await api.markers.list({ include_hidden: true, limit: 100 });
    expect(visible.items.some((m) => m.id === target)).toBe(false);

    await api.auth.logout(api.session.getAuth()!.refresh_token);
    await loginAs(api, 'maria_mod');
    const queue = await api.reports.queue({ status: 'pending', limit: 100 });
    expect(queue.items.filter((r) => r.target.id === target)).toHaveLength(3);
    expect(queue.items.every((r) => r.status === 'pending')).toBe(true);

    // Модератор видит скрытую метку только с include_hidden.
    const modList = await api.markers.list({ include_hidden: true, limit: 100 });
    expect(modList.items.some((m) => m.id === target)).toBe(true);
    const hidden = await api.markers.get(target);
    expect(hidden.status).toBe('hidden');
  });

  it('жалоба на комментарий скрывает его после 3 жалоб', async () => {
    const api = new MockCampusApi();
    const commentId = 'k0000000-0000-4000-8000-000000000001';
    for (const username of ['ivan_p', 'anna_k', 'petya_m']) {
      if (api.session.getAuth()) {
        await api.auth.logout(api.session.getAuth()!.refresh_token);
      }
      await loginAs(api, username);
      await api.reports.create({ comment_id: commentId, reason: 'abuse' });
    }
    const page = await api.comments.list(MOCK_IDS.markers.concert, { limit: 100 });
    expect(page.items.some((c) => c.id === commentId)).toBe(false);
  });

  it('очередь, действия и журнал аудита доступны только модератору', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'ivan_p');
    await expectApiError(api.reports.queue({}), 'FORBIDDEN_ROLE');
    await expectApiError(api.reports.get('r0000000-0000-4000-8000-000000000001'), 'FORBIDDEN_ROLE');
    await expectApiError(api.moderation.history({}), 'FORBIDDEN_ROLE');
    await expectApiError(
      api.moderation.apply({
        target_type: 'marker',
        target_id: MOCK_IDS.markers.glass,
        action: 'hide',
        reason: 'спам',
      }),
      'FORBIDDEN_ROLE',
    );
  });

  it('действие модератора требует причину, пишется в аудит и применяется к цели', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'maria_mod');
    const queueBefore = await api.reports.queue({ status: 'pending', limit: 100 });
    expect(queueBefore.items.length).toBeGreaterThan(0);
    const report: ReportDto = queueBefore.items[0]!;

    const noReason = await expectApiError(
      api.moderation.apply({
        report_id: report.id,
        target_type: report.target.type,
        target_id: report.target.id,
        action: 'hide',
        reason: '   ',
      }),
      'VALIDATION_ERROR',
    );
    expect(noReason.fields.map((f) => f.field)).toContain('reason');

    const action = await api.moderation.apply({
      report_id: report.id,
      target_type: report.target.type,
      target_id: report.target.id,
      action: 'hide',
      reason: 'Нарушение правил',
    });
    expect(action.moderator.username).toBe('maria_mod');
    expect(action.action).toBe('hide');
    expect(action.reason).toBe('Нарушение правил');
    expect(action.report_id).toBe(report.id);
    expect(action.created_at).toBeTruthy();

    const history = await api.moderation.history({ limit: 100 });
    expect(history.items[0]).toMatchObject({
      id: action.id,
      target_type: report.target.type,
      target_id: report.target.id,
      action: 'hide',
      reason: 'Нарушение правил',
    });
    expect(history.items[0]?.moderator.username).toBe('maria_mod');

    // Жалоба ушла из очереди pending.
    const queueAfter = await api.reports.queue({ status: 'pending', limit: 100 });
    expect(queueAfter.items.some((r) => r.id === report.id)).toBe(false);
    const resolved = await api.reports.get(report.id);
    expect(resolved.status).toBe('resolved');

    // approve отклоняет жалобу (rejected).
    const next = (await api.reports.queue({ status: 'pending', limit: 100 })).items[0]!;
    await api.moderation.apply({
      report_id: next.id,
      target_type: next.target.type,
      target_id: next.target.id,
      action: 'approve',
      reason: 'Жалоба необоснована',
    });
    expect((await api.reports.get(next.id)).status).toBe('rejected');
  });

  it('блокировка пользователя запрещает ему публиковать метки и комментарии', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'maria_mod');
    await api.moderation.apply({
      target_type: 'user',
      target_id: MOCK_IDS.users.anna,
      action: 'block',
      reason: 'Систематический спам',
    });

    await api.auth.logout(api.session.getAuth()!.refresh_token);
    await loginAs(api, 'anna_k');
    await expectApiError(
      api.markers.create(
        { type: 'announcement', text: 'Я всё ещё могу писать?', location: { lat: 55.93, lon: 37.79 } },
        'blocked-marker',
      ),
      'USER_BLOCKED',
    );
    await expectApiError(
      api.comments.create(MOCK_IDS.markers.concert, { text: 'Комментарий' }),
      'USER_BLOCKED',
    );

    // Действие с разблокировкой возвращает доступ.
    await api.auth.logout(api.session.getAuth()!.refresh_token);
    await loginAs(api, 'maria_mod');
    await api.moderation.apply({
      target_type: 'user',
      target_id: MOCK_IDS.users.anna,
      action: 'unblock',
      reason: 'Апелляция удовлетворена',
    });
    await api.auth.logout(api.session.getAuth()!.refresh_token);
    await loginAs(api, 'anna_k');
    const created: MarkerDto = await api.markers.create(
      { type: 'announcement', text: 'Снова на связи', location: { lat: 55.93, lon: 37.79 } },
      'unblocked-marker',
    );
    expect(created.author.id).toBe(MOCK_IDS.users.anna);
  });
});

describe('MockCampusApi: загрузки и realtime', () => {
  it('presign проверяет назначение, MIME-тип и размер файла', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'ivan_p');
    const markerPhoto = await api.uploads.presign({
      purpose: 'marker_photo',
      content_type: 'image/jpeg',
      size_bytes: 1024,
    });
    expect(markerPhoto.upload_url).toContain('https://');
    expect(markerPhoto.method).toBe('PUT');
    expect(markerPhoto.storage_key).toMatch(/^marker_photo\//);

    await expectApiError(
      api.uploads.presign({ purpose: 'avatar', content_type: 'application/pdf', size_bytes: 100 }),
      'VALIDATION_ERROR',
    );
    await expectApiError(
      api.uploads.presign({ purpose: 'avatar', content_type: 'image/png', size_bytes: 3 * 1024 * 1024 }),
      'VALIDATION_ERROR',
    );

    const file = new File([new Uint8Array(64)], 'avatar.png', { type: 'image/png' });
    const uploaded = await api.uploads.upload(file, 'avatar');
    expect(uploaded.storage_key).toMatch(/^avatar\//);
  });

  it('realtime: подключается, доставляет события и отписывается', async () => {
    vi.useFakeTimers();
    const api = new MockCampusApi();
    try {
      const auth = await loginAs(api, 'ivan_p');
      const statuses: RealtimeStatus[] = [];
      const events: RealtimeEventMessage[] = [];
      const unsubscribe = api.realtime.connect(['map:global', userRoom(auth.user.id)], {
        onStatus: (status) => statuses.push(status),
        onEvent: (event) => events.push(event),
      });

      expect(statuses).toEqual(['connecting']);
      await vi.advanceTimersByTimeAsync(250);
      expect(statuses).toEqual(['connecting', 'online']);

      const created = await api.markers.create(
        { type: 'announcement', text: 'Событие для realtime', location: { lat: 55.9305, lon: 37.789 } },
        'rt-1',
      );
      const createdEvent = events.find((e) => e.type === 'marker.created');
      expect(createdEvent).toBeTruthy();
      const payload = createdEvent!.payload as { id: string; text: string };
      expect(payload.id).toBe(created.id);
      expect(payload.text).toBe('Событие для realtime');

      const beforeUnsub = events.length;
      unsubscribe();
      await api.markers.create(
        { type: 'announcement', text: 'После отписки', location: { lat: 55.9305, lon: 37.789 } },
        'rt-2',
      );
      expect(events.length).toBe(beforeUnsub);
    } finally {
      api.demo.reset();
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('realtime: mock-события приходят подписчику (новая метка и комментарий)', async () => {
    vi.useFakeTimers();
    const api = new MockCampusApi();
    try {
      const auth = await loginAs(api, 'ivan_p');
      const events: RealtimeEventMessage[] = [];
      const unsubscribe = api.realtime.connect(['map:global', userRoom(auth.user.id)], {
        onEvent: (event) => events.push(event),
      });
      await vi.advanceTimersByTimeAsync(9_100);
      const markerEvent = events.find((e) => e.type === 'marker.created');
      expect(markerEvent).toBeTruthy();
      expect((markerEvent!.payload as { text: string }).text).toContain('Кофе-поинт');

      await vi.advanceTimersByTimeAsync(13_000);
      expect(events.some((e) => e.type === 'comment.created')).toBe(true);
      expect(events.some((e) => e.type === 'notification.mention')).toBe(true);
      unsubscribe();
    } finally {
      api.demo.reset();
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });
});

describe('MockCampusApi: пагинация', () => {
  it('возвращает курсор и ограничивает размер страницы', async () => {
    const api = new MockCampusApi();
    await loginAs(api, 'ivan_p');
    const first = await api.markers.list({
      near: '55.9305,37.789',
      radius: 1000,
      limit: 2,
    });
    expect(first.items).toHaveLength(2);
    expect(first.next_cursor).not.toBeNull();

    const second = await api.markers.list({
      near: '55.9305,37.789',
      radius: 1000,
      limit: 2,
      cursor: first.next_cursor!,
    });
    expect(second.items).toHaveLength(2);
    expect(second.items[0]!.id).not.toBe(first.items[0]!.id);

    const huge = await api.markers.list({
      near: '55.9305,37.789',
      radius: 1000,
      limit: 9999,
    });
    expect(huge.items.length).toBeLessThanOrEqual(PAGINATION.maxLimit);
  });
});

// Типы используются только для проверки компиляции тестовых данных.
export type _TestTypes = { markerType: MarkerType; me: MeDto };
