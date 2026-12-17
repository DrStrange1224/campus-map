import type { Timestamp, Uuid } from '../base';
import type { Role } from '../enums';

/** Краткая публичная карточка пользователя. */
export interface UserBriefDto {
  id: Uuid;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: Role;
  /** role === 'official' → бейдж «Официально» (FR-18). */
  is_official: boolean;
}

/** Настройки приватности профиля. По умолчанию все поля false (FR-04). */
export interface PrivacySettingsDto {
  show_faculty: boolean;
  show_course: boolean;
  show_activity: boolean;
}

/** Собственный профиль (GET /users/me). */
export interface MeDto extends UserBriefDto {
  faculty: string | null;
  course: number | null;
  privacy_settings: PrivacySettingsDto;
  created_at: Timestamp;
}

/** Тело PATCH /users/me (FR-03, FR-04). */
export interface UpdateProfileInput {
  display_name?: string;
  faculty?: string | null;
  course?: number | null;
  avatar_url?: string | null;
  privacy_settings?: Partial<PrivacySettingsDto>;
}

/** Тело PATCH /users/{id}/role — назначение роли администратором (FR-18). */
export interface ChangeRoleRequest {
  role: Role;
}

/** Публичный профиль другого пользователя (GET /users/{id}). */
export interface PublicProfileDto extends UserBriefDto {
  /** null, если скрыто настройками приватности. */
  faculty: string | null;
  /** null, если скрыто настройками приватности. */
  course: number | null;
  /** null, если скрыто настройками приватности. */
  last_seen_at: Timestamp | null;
}
