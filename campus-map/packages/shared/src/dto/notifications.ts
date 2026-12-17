import type { Timestamp, Uuid } from '../base';
import type { NotificationType } from '../enums';
import type { UserBriefDto } from './users';

export interface NotificationDto {
  id: Uuid;
  type: NotificationType;
  actor: UserBriefDto | null;
  marker_id: Uuid | null;
  comment_id: Uuid | null;
  is_read: boolean;
  created_at: Timestamp;
}
