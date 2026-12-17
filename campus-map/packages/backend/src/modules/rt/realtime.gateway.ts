import { createHash, randomBytes } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import type { Duplex } from 'node:stream';
import {
  AUTH_POLICY,
  GLOBAL_ROOM,
  RATE_LIMITS,
  REALTIME_POLICY,
  buildRealtimeUrl,
  type DomainEvent,
  type RealtimeSocket,
  type RealtimeTicketDto,
  type Role,
  type Viewer,
} from '@campus-map/shared';
import { WebSocketServer, WebSocket } from 'ws';
import { AppConfigService } from '../../config/app-config.service';
import { RealtimeService } from './realtime.service';
import { RealtimeTicketsRepository } from './realtime-tickets.repository';

export const WS_CLOSE_CODES = {
  invalidTicket: 4401,
  forbiddenRoom: 4403,
  heartbeatTimeout: 4408,
  tooManyConnections: 4429,
} as const;

export const WS_PATH = '/ws';

type PingCapableSocket = RealtimeSocket & {
  ping?: () => void;
  onPong?: (listener: () => void) => void;
};

interface Connection {
  id: string;
  userId: string;
  role: Role;
  socket: RealtimeSocket;
  deliveredSeqs: Set<number>;
  messageTimestamps: number[];
  lastSeenAt: number;
  replaying: boolean;
  pendingEvents: DomainEvent[];
  messageQueue: Promise<void>;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function toText(data: unknown): string {
  if (typeof data === 'string') return data;
  if (data instanceof Uint8Array) return Buffer.from(data).toString('utf8');
  return String(data);
}

/**
 * Сообщения комнат: user:* приватны, map:* и marker:* доступны
 * аутентифицированным клиентам при корректном идентификаторе.
 */
export function isRoomAllowed(room: string, userId: string): boolean {
  if (room === GLOBAL_ROOM) return true;
  if (room.startsWith('map:')) {
    return UUID_PATTERN.test(room.slice('map:'.length));
  }
  if (room.startsWith('marker:')) {
    return UUID_PATTERN.test(room.slice('marker:'.length));
  }
  if (room.startsWith('user:')) {
    return room === `user:${userId}`;
  }
  return false;
}

/** Адаптер реального ws-соединения к транспортному интерфейсу RealtimeSocket. */
class WsRealtimeSocket implements PingCapableSocket {
  readonly rooms = new Set<string>();
  private readonly pongListeners: (() => void)[] = [];

  constructor(private readonly ws: WebSocket) {}

  send(data: string): void {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(data);
    }
  }

  close(code?: number, reason?: string): void {
    try {
      this.ws.close(code, reason);
    } catch {
      // Соединение уже закрыто.
    }
  }

  on(event: 'message' | 'close' | 'error', listener: (...args: unknown[]) => void): void {
    if (event === 'message') {
      this.ws.on('message', (data) => listener(data.toString('utf8')));
    } else if (event === 'close') {
      this.ws.on('close', (code, reason) => listener(code, reason.toString()));
    } else {
      this.ws.on('error', (error) => listener(error));
    }
  }

  ping(): void {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.ping();
    }
  }

  onPong(listener: () => void): void {
    this.pongListeners.push(listener);
    this.ws.on('pong', () => {
      for (const callback of this.pongListeners) callback();
    });
  }
}

@Injectable()
export class RealtimeGatewayService
  implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(RealtimeGatewayService.name);
  private readonly connections = new Map<string, Connection>();
  private wss?: WebSocketServer;
  private httpServer?: HttpServer;
  private upgradeListener?: (
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ) => void;
  private unsubscribe?: () => void;
  private heartbeatTimer?: ReturnType<typeof setInterval>;
  private connectionCounter = 0;

  constructor(
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
    @Inject(RealtimeTicketsRepository)
    private readonly tickets: RealtimeTicketsRepository,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(HttpAdapterHost) private readonly adapterHost: HttpAdapterHost,
  ) {}

  onModuleInit(): void {
    this.unsubscribe = this.realtime.onEvent((event) => this.deliverEvent(event));
    this.heartbeatTimer = setInterval(() => {
      this.runHeartbeat();
    }, REALTIME_POLICY.heartbeatIntervalMs);
    this.heartbeatTimer.unref?.();
  }

  onApplicationBootstrap(): void {
    // ExpressAdapter.getInstance() возвращает Express-приложение, а не
    // HTTP-сервер, поэтому upgrade-события нужно вешать на getHttpServer().
    const adapter = this.adapterHost.httpAdapter;
    const server = (adapter?.getHttpServer?.() ??
      adapter?.getInstance?.()) as HttpServer | undefined;
    if (server) {
      this.attachServer(server);
    }
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = undefined;
    }
    for (const connection of [...this.connections.values()]) {
      connection.socket.close(1001, 'server_shutdown');
      this.cleanupConnection(connection);
    }
    if (this.httpServer && this.upgradeListener) {
      this.httpServer.off('upgrade', this.upgradeListener);
    }
    this.wss?.close();
    this.wss = undefined;
    this.httpServer = undefined;
    this.upgradeListener = undefined;
  }

  attachServer(server: HttpServer): void {
    if (this.wss && this.httpServer === server) return;
    this.httpServer = server;
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
    this.upgradeListener = (request, socket, head) => {
      let pathname = '';
      let ticket = '';
      try {
        const url = new URL(request.url ?? '/', 'http://localhost');
        pathname = url.pathname;
        ticket = url.searchParams.get('ticket') ?? '';
      } catch {
        socket.destroy();
        return;
      }
      if (pathname !== WS_PATH) {
        socket.destroy();
        return;
      }
      this.wss?.handleUpgrade(request, socket, head, (ws) => {
        const adapter = new WsRealtimeSocket(ws);
        void this.connect(ticket, adapter).catch((error: unknown) => {
          this.logger.error(
            `WebSocket handshake failed: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
          adapter.close(1011, 'internal_error');
        });
      });
    };
    server.on('upgrade', this.upgradeListener);
  }

  /**
   * Публичный URL WebSocket для ответа POST /realtime/ticket.
   * Приоритет: REALTIME_PUBLIC_URL → Host текущего запроса (LAN IP/localhost)
   * → HOST/PORT из конфигурации.
   */
  getPublicUrl(request?: {
    host?: string;
    forwardedProto?: string;
    secure?: boolean;
  }): string {
    const configured = this.config.realtimePublicUrl;
    if (configured) return configured.replace(/\/+$/, '');
    if (request?.host) {
      const secure =
        request.forwardedProto === 'https' || Boolean(request.secure);
      return `${secure ? 'wss' : 'ws'}://${request.host}${WS_PATH}`;
    }
    const bindHost = this.config.host;
    const host =
      bindHost === '0.0.0.0' || bindHost === '::' || bindHost === ''
        ? 'localhost'
        : bindHost;
    return buildRealtimeUrl({ host, port: this.config.port, path: WS_PATH });
  }

  async issueTicket(
    viewer: Viewer,
    request?: { host?: string; forwardedProto?: string; secure?: boolean },
  ): Promise<RealtimeTicketDto> {
    const ticket = `rt_${randomBytes(24).toString('base64url')}`;
    const expiresIn = AUTH_POLICY.realtimeTicketTtlSeconds;
    await this.tickets.create({
      ticketHash: sha256(ticket),
      userId: viewer.id,
      role: viewer.role,
      expiresAt: new Date(Date.now() + expiresIn * 1000),
    });
    return {
      ticket,
      expires_in: expiresIn,
      url: this.getPublicUrl(request),
    };
  }

  async connect(ticket: string, socket: RealtimeSocket): Promise<void> {
    const consumed = ticket ? await this.tickets.consume(sha256(ticket)) : null;
    if (!consumed) {
      socket.close(WS_CLOSE_CODES.invalidTicket, 'invalid_ticket');
      return;
    }
    if (consumed.is_blocked) {
      socket.close(WS_CLOSE_CODES.forbiddenRoom, 'user_blocked');
      return;
    }
    if (this.userConnections(consumed.user_id).length >= RATE_LIMITS.wsConnectionsPerUser) {
      socket.close(WS_CLOSE_CODES.tooManyConnections, 'too_many_connections');
      return;
    }

    const connection: Connection = {
      id: `conn_${++this.connectionCounter}`,
      userId: consumed.user_id,
      role: consumed.role,
      socket,
      deliveredSeqs: new Set(),
      messageTimestamps: [],
      lastSeenAt: Date.now(),
      replaying: false,
      pendingEvents: [],
      messageQueue: Promise.resolve(),
    };
    this.connections.set(connection.id, connection);
    socket.rooms.add(`user:${connection.userId}`);

    const pongSocket = socket as PingCapableSocket;
    pongSocket.onPong?.(() => {
      connection.lastSeenAt = Date.now();
    });

    socket.on('message', (data) => {
      const raw = toText(data);
      connection.messageQueue = connection.messageQueue
        .then(() => this.handleMessage(connection, raw))
        .catch((error: unknown) => {
          this.logger.warn(
            `WebSocket message error: ${
              error instanceof Error ? error.message : String(error)
            }`,
          );
        });
    });
    socket.on('close', () => {
      this.cleanupConnection(connection);
    });
    socket.on('error', () => {
      this.cleanupConnection(connection);
    });
  }

  private userConnections(userId: string): Connection[] {
    return [...this.connections.values()].filter((c) => c.userId === userId);
  }

  private userRoomCount(userId: string): number {
    const rooms = new Set<string>();
    for (const connection of this.userConnections(userId)) {
      for (const room of connection.socket.rooms) rooms.add(room);
    }
    return rooms.size;
  }

  private cleanupConnection(connection: Connection): void {
    if (!this.connections.has(connection.id)) return;
    this.connections.delete(connection.id);
    connection.socket.rooms.clear();
    connection.pendingEvents = [];
  }

  private sendJson(socket: RealtimeSocket, payload: unknown): void {
    socket.send(JSON.stringify(payload));
  }

  private sendError(socket: RealtimeSocket, code: string, message: string): void {
    this.sendJson(socket, { op: 'error', code, message });
  }

  private async handleMessage(connection: Connection, raw: string): Promise<void> {
    if (!this.connections.has(connection.id)) return;
    const now = Date.now();
    connection.lastSeenAt = now;
    connection.messageTimestamps = connection.messageTimestamps.filter(
      (timestamp) => now - timestamp < 1000,
    );
    const userMessages = this.userConnections(connection.userId)
      .flatMap((item) => item.messageTimestamps)
      .filter((timestamp) => now - timestamp < 1000);
    if (userMessages.length >= RATE_LIMITS.wsMessagesPerSecond) {
      this.sendError(
        connection.socket,
        'RATE_LIMITED',
        'Превышен лимит сообщений в секунду',
      );
      return;
    }
    connection.messageTimestamps.push(now);

    let message: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('not an object');
      }
      message = parsed as Record<string, unknown>;
    } catch {
      this.sendError(connection.socket, 'BAD_REQUEST', 'Некорректный JSON');
      return;
    }

    switch (message.op) {
      case 'ping':
        this.sendJson(connection.socket, { op: 'pong' });
        return;
      case 'subscribe':
        this.handleSubscribe(connection, message.rooms);
        return;
      case 'unsubscribe':
        this.handleUnsubscribe(connection, message.rooms);
        return;
      case 'resume':
        await this.handleResume(connection, message.since_seq);
        return;
      default:
        this.sendError(connection.socket, 'BAD_REQUEST', 'Неизвестная операция');
    }
  }

  private handleSubscribe(connection: Connection, rawRooms: unknown): void {
    if (
      !Array.isArray(rawRooms) ||
      rawRooms.some((room) => typeof room !== 'string')
    ) {
      this.sendError(connection.socket, 'BAD_REQUEST', 'Ожидается массив комнат');
      return;
    }
    const rooms = rawRooms as string[];
    for (const room of rooms) {
      if (!isRoomAllowed(room, connection.userId)) {
        connection.socket.close(WS_CLOSE_CODES.forbiddenRoom, 'forbidden_room');
        this.cleanupConnection(connection);
        return;
      }
    }
    for (const room of rooms) {
      if (connection.socket.rooms.has(room)) continue;
      const alreadyUsed = [...this.connections.values()].some(
        (other) =>
          other.userId === connection.userId &&
          other.socket.rooms.has(room),
      );
      if (
        !alreadyUsed &&
        this.userRoomCount(connection.userId) >= RATE_LIMITS.wsRoomsPerUser
      ) {
        this.sendError(
          connection.socket,
          'ROOM_LIMIT',
          'Превышен лимит комнат на пользователя',
        );
        continue;
      }
      connection.socket.rooms.add(room);
    }
  }

  private handleUnsubscribe(connection: Connection, rawRooms: unknown): void {
    if (
      !Array.isArray(rawRooms) ||
      rawRooms.some((room) => typeof room !== 'string')
    ) {
      this.sendError(connection.socket, 'BAD_REQUEST', 'Ожидается массив комнат');
      return;
    }
    for (const room of rawRooms as string[]) {
      if (room === `user:${connection.userId}`) continue;
      connection.socket.rooms.delete(room);
    }
  }

  private async handleResume(
    connection: Connection,
    rawSinceSeq: unknown,
  ): Promise<void> {
    if (
      typeof rawSinceSeq !== 'number' ||
      !Number.isInteger(rawSinceSeq) ||
      rawSinceSeq < 0
    ) {
      this.sendError(
        connection.socket,
        'BAD_REQUEST',
        'since_seq должен быть неотрицательным целым числом',
      );
      return;
    }
    connection.replaying = true;
    try {
      const result = await this.realtime.resume(rawSinceSeq);
      if (result.kind === 'resync_required') {
        this.sendJson(connection.socket, {
          op: 'event',
          id: `evt_${randomBytes(16).toString('hex')}`,
          seq: result.last_available_seq,
          type: 'resync_required',
          ts: new Date().toISOString(),
          payload: { last_available_seq: result.last_available_seq },
        });
        return;
      }
      for (const event of result.events) {
        if (this.eventMatchesRooms(event, connection)) {
          this.deliverToConnection(connection, event);
        }
      }
    } finally {
      connection.replaying = false;
      const pending = connection.pendingEvents;
      connection.pendingEvents = [];
      for (const event of pending) {
        if (this.eventMatchesRooms(event, connection)) {
          this.deliverToConnection(connection, event);
        }
      }
    }
  }

  private eventMatchesRooms(event: DomainEvent, connection: Connection): boolean {
    return event.rooms.some((room) => connection.socket.rooms.has(room));
  }

  private deliverToConnection(connection: Connection, event: DomainEvent): void {
    if (connection.deliveredSeqs.has(event.seq)) return;
    connection.deliveredSeqs.add(event.seq);
    if (connection.deliveredSeqs.size > 20_000) {
      const oldest = connection.deliveredSeqs.values().next().value;
      if (oldest !== undefined) connection.deliveredSeqs.delete(oldest);
    }
    this.sendJson(connection.socket, {
      op: 'event',
      id: event.id,
      seq: event.seq,
      type: event.type,
      ts: event.occurred_at,
      payload: event.payload,
    });
  }

  private deliverEvent(event: DomainEvent): void {
    for (const connection of [...this.connections.values()]) {
      if (!this.eventMatchesRooms(event, connection)) continue;
      if (connection.replaying) {
        connection.pendingEvents.push(event);
        continue;
      }
      this.deliverToConnection(connection, event);
    }
    if (event.type === 'user.blocked') {
      const payload = event.payload as { user_id?: string };
      if (payload.user_id) {
        for (const connection of this.userConnections(payload.user_id)) {
          connection.socket.close(WS_CLOSE_CODES.forbiddenRoom, 'user_blocked');
          this.cleanupConnection(connection);
        }
      }
    }
  }

  private runHeartbeat(now = Date.now()): void {
    for (const connection of [...this.connections.values()]) {
      if (now - connection.lastSeenAt > REALTIME_POLICY.heartbeatTimeoutMs) {
        connection.socket.close(
          WS_CLOSE_CODES.heartbeatTimeout,
          'heartbeat_timeout',
        );
        this.cleanupConnection(connection);
        continue;
      }
      (connection.socket as PingCapableSocket).ping?.();
    }
  }

  /** Доступно для тестов: проверить таймаут heartbeat в заданный момент. */
  checkHeartbeats(now: number): void {
    this.runHeartbeat(now);
  }

  /** Количество активных соединений (для тестов и диагностики). */
  activeConnections(): number {
    return this.connections.size;
  }
}
