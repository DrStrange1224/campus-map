import type { Timestamp, Uuid } from '../base';
import type {
  ModerationAction,
  ModerationTargetType,
  ReportReason,
  ReportStatus,
  ReportTargetType,
} from '../enums';
import type { UserBriefDto } from './users';

/** Цель жалобы с кратким предпросмотром для очереди модерации. */
export interface ReportTargetDto {
  type: ReportTargetType;
  id: Uuid;
  preview: string;
}

export interface ReportDto {
  id: Uuid;
  reporter: UserBriefDto;
  target: ReportTargetDto;
  reason: ReportReason;
  status: ReportStatus;
  created_at: Timestamp;
}

export interface ModerationActionDto {
  id: Uuid;
  moderator: UserBriefDto;
  report_id: Uuid | null;
  target_type: ModerationTargetType;
  target_id: Uuid;
  action: ModerationAction;
  reason: string;
  created_at: Timestamp;
}

/** POST /reports — ровно одно из marker_id / comment_id. */
export interface CreateReportRequest {
  marker_id?: Uuid;
  comment_id?: Uuid;
  reason: ReportReason;
}

/** POST /moderation/actions. */
export interface ApplyModerationActionRequest {
  report_id?: Uuid;
  target_type: ModerationTargetType;
  target_id: Uuid;
  action: ModerationAction;
  reason: string;
}
