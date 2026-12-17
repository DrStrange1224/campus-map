import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import type { Viewer } from '@campus-map/shared';
import type { UserRecord } from '../src/modules/acc/auth/auth.repository';
import type { UsersRepository, PublicUserRecord } from '../src/modules/acc/users.repository';
import { UsersService, toPublicProfileDto } from '../src/modules/acc/users.service';

const viewer: Viewer = {
  id: '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e70',
  role: 'student',
  session_id: '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e71',
};

function makeUser(overrides: Partial<PublicUserRecord> = {}): PublicUserRecord {
  return {
    id: viewer.id,
    username: 'student',
    password_hash: 'hash',
    display_name: 'Студент',
    faculty: 'ФКН',
    course: 2,
    avatar_url: null,
    role: 'student',
    privacy_settings: {
      show_faculty: false,
      show_course: false,
      show_activity: false,
    },
    is_blocked: false,
    created_at: new Date('2026-01-01T00:00:00Z'),
    updated_at: new Date('2026-01-01T00:00:00Z'),
    last_seen_at: new Date('2026-12-17T10:00:00Z'),
    ...overrides,
  } as UserRecord & { last_seen_at: Date | null };
}

describe('UsersService', () => {
  function createService() {
    const repo = {
      findById: vi.fn(),
      update: vi.fn(),
    };
    const service = new UsersService(repo as unknown as UsersRepository);
    return { repo, service };
  }

  it('возвращает собственный профиль целиком', async () => {
    const { repo, service } = createService();
    repo.findById.mockResolvedValue(makeUser());

    const result = await service.me(viewer);

    expect(result).toMatchObject({
      id: viewer.id,
      username: 'student',
      faculty: 'ФКН',
      course: 2,
      privacy_settings: {
        show_faculty: false,
        show_course: false,
        show_activity: false,
      },
    });
  });

  it('скрывает факультет, курс и активность в публичном профиле', async () => {
    const { repo, service } = createService();
    repo.findById.mockResolvedValue(makeUser());

    const hidden = await service.publicProfile(viewer.id);
    expect(hidden).toMatchObject({
      faculty: null,
      course: null,
      last_seen_at: null,
    });

    repo.findById.mockResolvedValue(
      makeUser({
        privacy_settings: {
          show_faculty: true,
          show_course: true,
          show_activity: true,
        },
      }),
    );
    const visible = await service.publicProfile(viewer.id);
    expect(visible).toMatchObject({
      faculty: 'ФКН',
      course: 2,
      last_seen_at: '2026-12-17T10:00:00.000Z',
    });
  });

  it('скрывает заблокированного и отсутствующего пользователя за 404', async () => {
    const { repo, service } = createService();
    repo.findById.mockResolvedValueOnce(null);
    await expect(service.publicProfile(viewer.id)).rejects.toMatchObject({
      code: 'MARKER_NOT_FOUND',
      status: 404,
    });
    repo.findById.mockResolvedValueOnce(makeUser({ is_blocked: true }));
    await expect(service.publicProfile(viewer.id)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('обновляет поля профиля и сливает настройки приватности', async () => {
    const { repo, service } = createService();
    repo.findById.mockResolvedValue(makeUser());
    repo.update.mockImplementation(async (_id, input) =>
      makeUser({
        display_name: input.display_name ?? 'Студент',
        faculty: input.faculty === undefined ? 'ФКН' : input.faculty,
        course: input.course === undefined ? 2 : input.course,
        privacy_settings: input.privacy_settings ?? makeUser().privacy_settings,
      }),
    );

    const result = await service.updateMe(viewer, {
      display_name: ' Иван ',
      faculty: null,
      course: 3,
      privacy_settings: { show_faculty: true },
    });

    expect(repo.update).toHaveBeenCalledWith(viewer.id, {
      display_name: 'Иван',
      faculty: null,
      course: 3,
      privacy_settings: {
        show_faculty: true,
        show_course: false,
        show_activity: false,
      },
    });
    expect(result.display_name).toBe('Иван');
    expect(result.privacy_settings.show_faculty).toBe(true);
  });

  it('toPublicProfileDto не отдаёт скрытые поля', () => {
    const dto = toPublicProfileDto(makeUser());
    expect(dto).not.toHaveProperty('password_hash');
    expect(dto.faculty).toBeNull();
  });

  it('назначает роль только администратор', async () => {
    const { repo, service } = createService();
    repo.update = repo.update as unknown;
    const updateRole = vi.fn().mockResolvedValue(makeUser({ role: 'official' }));
    (repo as unknown as { updateRole: typeof updateRole }).updateRole = updateRole;

    await expect(
      service.changeRole(viewer, viewer.id, 'official'),
    ).rejects.toMatchObject({ code: 'FORBIDDEN_ROLE', status: 403 });

    const result = await service.changeRole(
      { ...viewer, role: 'admin' },
      viewer.id,
      'official',
    );
    expect(updateRole).toHaveBeenCalledWith(viewer.id, 'official');
    expect(result.is_official).toBe(true);
    expect(result.role).toBe('official');
  });
});
