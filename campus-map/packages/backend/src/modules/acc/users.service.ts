import { Inject, Injectable } from '@nestjs/common';
import type {
  MeDto,
  PublicProfileDto,
  UpdateProfileInput,
  UserBriefDto,
  UsersService as UsersServiceContract,
  Viewer,
} from '@campus-map/shared';
import { AppException } from '../../common/http/app-exception';
import { toMeDto, toUserBriefDto } from './user.mapper';
import { UsersRepository, type PublicUserRecord } from './users.repository';
import { toIsoTimestamp } from './time';

@Injectable()
export class UsersService implements UsersServiceContract {
  constructor(@Inject(UsersRepository) private readonly repo: UsersRepository) {}

  async me(viewer: Viewer): Promise<MeDto> {
    const user = await this.repo.findById(viewer.id);
    if (!user) {
      throw new AppException('TOKEN_INVALID', { detail: 'Пользователь не найден' });
    }
    return toMeDto(user);
  }

  async updateMe(viewer: Viewer, patch: UpdateProfileInput): Promise<MeDto> {
    const current = await this.repo.findById(viewer.id);
    if (!current) {
      throw new AppException('TOKEN_INVALID', { detail: 'Пользователь не найден' });
    }

    const mergedPrivacy = patch.privacy_settings
      ? { ...current.privacy_settings, ...patch.privacy_settings }
      : undefined;

    const updated = await this.repo.update(viewer.id, {
      ...(patch.display_name !== undefined
        ? { display_name: patch.display_name.trim() }
        : {}),
      ...(patch.faculty !== undefined ? { faculty: patch.faculty } : {}),
      ...(patch.course !== undefined ? { course: patch.course } : {}),
      ...(patch.avatar_url !== undefined ? { avatar_url: patch.avatar_url } : {}),
      ...(mergedPrivacy !== undefined ? { privacy_settings: mergedPrivacy } : {}),
    });
    if (!updated) {
      throw new AppException('TOKEN_INVALID', { detail: 'Пользователь не найден' });
    }
    return toMeDto(updated);
  }

  async publicProfile(id: string): Promise<PublicProfileDto> {
    const user = await this.repo.findById(id);
    if (!user || user.is_blocked) {
      throw new AppException('MARKER_NOT_FOUND', { detail: 'Пользователь не найден' });
    }
    return toPublicProfileDto(user);
  }

  async changeRole(
    viewer: Viewer,
    id: string,
    role: UserBriefDto['role'],
  ): Promise<UserBriefDto> {
    if (viewer.role !== 'admin') {
      throw new AppException('FORBIDDEN_ROLE', {
        detail: 'Назначать роли может только администратор',
      });
    }
    const updated = await this.repo.updateRole(id, role);
    if (!updated) {
      throw new AppException('MARKER_NOT_FOUND', {
        detail: 'Пользователь не найден',
      });
    }
    return toUserBriefDto(updated);
  }
}

export function toPublicProfileDto(user: PublicUserRecord): PublicProfileDto {
  const privacy = user.privacy_settings;
  return {
    ...toUserBriefDto(user),
    faculty: privacy.show_faculty ? user.faculty : null,
    course: privacy.show_course ? user.course : null,
    last_seen_at:
      privacy.show_activity && user.last_seen_at
        ? toIsoTimestamp(user.last_seen_at)
        : null,
  };
}
