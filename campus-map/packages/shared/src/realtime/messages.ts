import type { RealtimeEventMessage } from './events';
import type { RealtimeRoom } from './rooms';

/** Сообщения клиента → сервер (lab2.md, «Realtime-контракт»). */
export interface SubscribeMessage {
  op: 'subscribe';
  rooms: RealtimeRoom[];
}

export interface UnsubscribeMessage {
  op: 'unsubscribe';
  rooms: RealtimeRoom[];
}

export interface ResumeMessage {
  op: 'resume';
  /** Последний полученный клиентом seq. */
  since_seq: number;
}

export interface PingMessage {
  op: 'ping';
}

export type ClientRealtimeMessage =
  | SubscribeMessage
  | UnsubscribeMessage
  | ResumeMessage
  | PingMessage;

/** Ответ сервера на heartbeat-пинг. */
export interface PongMessage {
  op: 'pong';
}

export type ServerRealtimeMessage = RealtimeEventMessage | PongMessage;

/** Коды закрытия WebSocket-соединения. */
export const REALTIME_CLOSE_CODES = {
  /** Недействительный или истёкший тикет. */
  invalidTicket: 4401,
  /** Нет доступа к запрошенной комнате. */
  forbiddenRoom: 4403,
  /** Таймаут heartbeat. */
  heartbeatTimeout: 4408,
  /** Превышен лимит подключений. */
  connectionLimit: 4429,
} as const;

export type RealtimeCloseCode = (typeof REALTIME_CLOSE_CODES)[keyof typeof REALTIME_CLOSE_CODES];
