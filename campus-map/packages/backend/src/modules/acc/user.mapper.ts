import type { MeDto, UserBriefDto } from '@campus-map/shared';
import type { UserRecord } from './auth/auth.repository';

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export function toUserBriefDto(user: UserRecord): UserBriefDto {
  return {
    id: user.id,
    username: user.username,
    display_name: user.display_name,
    avatar_url: user.avatar_url,
    role: user.role,
    is_official: user.role === 'official',
  };
}

export function toMeDto(user: UserRecord): MeDto {
  return {
    ...toUserBriefDto(user),
    faculty: user.faculty,
    course: user.course,
    privacy_settings: user.privacy_settings,
    created_at: toIso(user.created_at),
  };
}
