import type { MarkerType, ReportReason, Role, UserBriefDto } from '@campus-map/shared';
import type { IconName } from './components/Icon';
import type { TranslationKey } from './i18n';

export const TYPE_KEYS: readonly MarkerType[] = ['event', 'question', 'incident', 'announcement'];

export const MARKER_META: Record<MarkerType, { icon: IconName; color: string }> = {
  event: { icon: 'star', color: '#7b61ff' },
  question: { icon: 'help', color: '#2f80ed' },
  incident: { icon: 'alert', color: '#eb5757' },
  announcement: { icon: 'info', color: '#27ae60' },
};

export const REPORT_REASON_KEYS: Record<ReportReason, TranslationKey> = {
  spam: 'reason.spam',
  abuse: 'reason.abuse',
  misinformation: 'reason.misinformation',
  forbidden: 'reason.forbidden',
  other: 'reason.other',
};

export const ROLE_KEYS: Record<Role, TranslationKey> = {
  student: 'roles.student',
  moderator: 'roles.moderator',
  official: 'roles.official',
  admin: 'roles.admin',
};

/** Подписи категорий точек интереса (FR-05). */
export const POI_CATEGORY_KEYS: Record<string, TranslationKey> = {
  canteen: 'poi.canteen',
  library: 'poi.library',
  sport: 'poi.sport',
  cafe: 'poi.cafe',
  entrance: 'poi.entrance',
  atm: 'poi.atm',
};

export function poiCategoryKey(category: string): TranslationKey {
  return POI_CATEGORY_KEYS[category] ?? 'poi.other';
}

export function typeLabelKey(type: MarkerType): TranslationKey {
  return `type.${type}` as TranslationKey;
}

export function typePluralKey(type: MarkerType): TranslationKey {
  return `typePlural.${type}` as TranslationKey;
}

/** Роль с доступом к панели модерации (FR-18). */
export function isModeratorRole(role: Role | null | undefined): boolean {
  return role === 'moderator' || role === 'admin';
}

/** Официальный представитель — бейдж «Официально» (FR-18). */
export function isOfficialUser(user: Pick<UserBriefDto, 'is_official' | 'role'> | null | undefined): boolean {
  return Boolean(user && (user.is_official || user.role === 'official'));
}

/** Градиент аватара по роли (как в прототипе). */
export function avatarGradient(user: Pick<UserBriefDto, 'role'> | null | undefined): string {
  if (user?.role === 'official') return 'linear-gradient(135deg,#7fbf9a,#4d9b72)';
  if (user?.role === 'moderator' || user?.role === 'admin') {
    return 'linear-gradient(135deg,#8fa9d6,#5a7fb8)';
  }
  return 'linear-gradient(135deg,#93a6bf,#647c9b)';
}
