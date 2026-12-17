/**
 * Перечисления и строковые union-типы предметной области.
 * Значения совпадают с lab2.md и колонками БД.
 */

export const ROLES = ['student', 'moderator', 'official', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const MARKER_TYPES = ['event', 'question', 'incident', 'announcement'] as const;
export type MarkerType = (typeof MARKER_TYPES)[number];

export const CONTENT_STATUSES = ['published', 'hidden', 'deleted'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const REPORT_STATUSES = ['pending', 'resolved', 'rejected'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_REASONS = [
  'spam',
  'abuse',
  'misinformation',
  'forbidden',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const MODERATION_ACTIONS = [
  'approve',
  'hide',
  'delete',
  'block',
  'unblock',
] as const;
export type ModerationAction = (typeof MODERATION_ACTIONS)[number];

export const NOTIFICATION_TYPES = ['mention', 'reply', 'moderation'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const SORT_ORDERS = ['recent', 'top', 'distance'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

export const MODERATION_TARGET_TYPES = ['marker', 'comment', 'user'] as const;
export type ModerationTargetType = (typeof MODERATION_TARGET_TYPES)[number];

export const REPORT_TARGET_TYPES = ['marker', 'comment'] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

export const UPLOAD_PURPOSES = ['marker_photo', 'avatar', 'floor_plan'] as const;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

export const MARKER_RADII_M = [100, 300, 1000] as const;
export type MarkerRadiusM = (typeof MARKER_RADII_M)[number];

export const REALTIME_EVENT_TYPES = [
  'marker.created',
  'marker.updated',
  'marker.hidden',
  'marker.resolved',
  'marker.expired',
  'marker.likes_updated',
  'comment.created',
  'comment.hidden',
  'notification.mention',
  'user.blocked',
  'resync_required',
] as const;
export type RealtimeEventType = (typeof REALTIME_EVENT_TYPES)[number];
