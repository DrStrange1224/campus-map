import type { Timestamp, Uuid } from '../base';
import type { RealtimeEventType } from '../enums';
import type { CommentDto } from '../dto/comments';
import type { MarkerDto } from '../dto/markers';
import type { NotificationDto } from '../dto/notifications';
import type { RealtimeRoom } from './rooms';

/**
 * Payload каждого типа realtime-события (lab2.md, «Realtime-контракт»).
 * Таблица «Тип события | Payload | Кому».
 */
export interface RealtimeEventPayloads {
  'marker.created': MarkerDto;
  'marker.updated': {
    marker: MarkerDto;
    changed_fields: string[];
  };
  'marker.hidden': {
    marker_id: Uuid;
    reason: 'moderation' | 'auto_reports';
  };
  'marker.resolved': {
    marker_id: Uuid;
    resolved_at: Timestamp;
  };
  'marker.expired': {
    marker_id: Uuid;
    expires_at: Timestamp;
  };
  'marker.likes_updated': {
    marker_id: Uuid;
    likes_count: number;
  };
  'comment.created': CommentDto;
  'comment.hidden': {
    comment_id: Uuid;
    marker_id: Uuid;
  };
  'notification.mention': NotificationDto;
  'user.blocked': {
    user_id: Uuid;
  };
  'resync_required': {
    last_available_seq: number;
  };
}

export type RealtimeEventPayload<T extends RealtimeEventType> = RealtimeEventPayloads[T];

/**
 * Внутреннее доменное событие, публикуемое через RealtimeGateway.publish.
 * seq монотонен; rooms определяет адресатов доставки.
 */
export interface DomainEvent<T extends RealtimeEventType = RealtimeEventType> {
  /** Идентификатор события вида evt_... */
  id: string;
  seq: number;
  type: T;
  occurred_at: Timestamp;
  rooms: RealtimeRoom[];
  payload: RealtimeEventPayloads[T];
}

/** Сообщение сервера по WebSocket (op = "event"). */
export interface RealtimeEventMessage<T extends RealtimeEventType = RealtimeEventType> {
  op: 'event';
  id: string;
  seq: number;
  type: T;
  ts: Timestamp;
  payload: RealtimeEventPayloads[T];
}
