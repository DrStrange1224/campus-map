import 'reflect-metadata';
import { createHash } from 'node:crypto';
import { createServer, type Server as HttpServer } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HttpAdapterHost } from '@nestjs/core';
import { WebSocket } from 'ws';
import type {
  DomainEvent,
  RealtimeSocket,
  RealtimeTicketDto,
  Viewer,
} from '@campus-map/shared';
import type { AppConfigService } from '../src/config/app-config.service';
import type { DatabaseService } from '../src/database/database.service';
import type { RealtimeGatewayService } from '../src/modules/rt/realtime.gateway';
import {
  RealtimeGatewayService as GatewayService,
  WS_CLOSE_CODES,
} from '../src/modules/rt/realtime.gateway';
import type { RealtimeService, ResumeResult } from '../src/modules/rt/realtime.service';
import { RealtimeService as RealtimeServiceImpl } from '../src/modules/rt/realtime.service';
import type {
  ConsumedTicket,
  RealtimeTicketsRepository,
} from '../src/modules/rt/realtime-tickets.repository';

const viewer: Viewer = {
  id: '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e70',
  role: 'student',
  session_id: '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e71',
};
const markerId = '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e72';
const buildingId = '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e73';

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

const flush = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

class FakeSocket implements RealtimeSocket {
  readonly rooms = new Set<string>();
  readonly sent: string[] = [];
  readonly closeCalls: { code?: number; reason?: string }[] = [];
  readonly ping = vi.fn();
  private readonly listeners = new Map<string, ((...args: unknown[]) => void)[]>();

  send(data: string): void {
    this.sent.push(data);
  }

  close(code?: number, reason?: string): void {
    this.closeCalls.push({ code, reason });
    this.emit('close');
  }

  on(event: 'message' | 'close' | 'error', listener: (...args: unknown[]) => void): void {
    const list = this.listeners.get(event) ?? [];
    list.push(listener);
    this.listeners.set(event, list);
  }

  emit(event: string, ...args: unknown[]): void {
    for (const listener of this.listeners.get(event) ?? []) {
      listener(...args);
    }
  }

  sendMessage(payload: unknown): void {
    this.emit('message', JSON.stringify(payload));
  }

  messages(): Record<string, unknown>[] {
    return this.sent.map((raw) => JSON.parse(raw) as Record<string, unknown>);
  }
}

function makeEvent(overrides: Partial<DomainEvent> = {}): DomainEvent {
  return {
    id: 'evt_test',
    seq: 100,
    type: 'marker.created',
    occurred_at: '2026-12-17T10:00:00.000Z',
    rooms: ['map:global', `marker:${markerId}`],
    payload: { id: markerId } as never,
    ...overrides,
  };
}

function createGatewayHarness(options: {
  consumed?: ConsumedTicket | null;
  config?: Partial<Pick<AppConfigService, 'host' | 'port' | 'realtimePublicUrl'>>;
  httpServer?: HttpServer;
} = {}) {
  let eventListener: ((event: DomainEvent) => void) | undefined;
  const realtime = {
    onEvent: vi.fn((listener: (event: DomainEvent) => void) => {
      eventListener = listener;
      return () => undefined;
    }),
    publish: vi.fn(),
    resume: vi.fn<() => Promise<ResumeResult>>().mockResolvedValue({
      kind: 'events',
      events: [],
    }),
  };
  const tickets = {
    create: vi.fn().mockResolvedValue(undefined),
    consume: vi.fn().mockResolvedValue(
      options.consumed === undefined
        ? { user_id: viewer.id, role: 'student', is_blocked: false }
        : options.consumed,
    ),
    purgeExpired: vi.fn(),
  };
  const config = {
    host: options.config?.host ?? '0.0.0.0',
    port: options.config?.port ?? 3000,
    realtimePublicUrl: options.config?.realtimePublicUrl ?? '',
  };
  const adapterHost = {
    httpAdapter: {
      getHttpServer: () => options.httpServer,
      // Как у ExpressAdapter: getInstance() отдаёт приложение, а не сервер.
      getInstance: () => undefined,
    },
  };
  const gateway = new GatewayService(
    realtime as unknown as RealtimeService,
    tickets as unknown as RealtimeTicketsRepository,
    config as unknown as AppConfigService,
    adapterHost as unknown as HttpAdapterHost,
  );
  return {
    gateway,
    realtime,
    tickets,
    eventListener: () => eventListener,
  };
}

describe('RealtimeGatewayService', () => {
  const gateways: RealtimeGatewayService[] = [];

  function setup(options?: Parameters<typeof createGatewayHarness>[0]) {
    const harness = createGatewayHarness(options);
    harness.gateway.onModuleInit();
    gateways.push(harness.gateway);
    return harness;
  }

  afterEach(() => {
    for (const gateway of gateways.splice(0)) {
      gateway.onModuleDestroy();
    }
    vi.restoreAllMocks();
  });

  it('выдаёт одноразовый тикет на 60 секунд и хранит только его хеш', async () => {
    const { gateway, tickets } = setup();
    const dto: RealtimeTicketDto = await gateway.issueTicket(viewer);
    expect(dto.ticket).toMatch(/^rt_/);
    expect(dto.expires_in).toBe(60);
    expect(dto.url).toBe('ws://localhost:3000/ws');
    expect(tickets.create).toHaveBeenCalledWith(
      expect.objectContaining({
        ticketHash: sha256(dto.ticket),
        userId: viewer.id,
        role: 'student',
      }),
    );
    const saved = tickets.create.mock.calls[0]![0] as { expiresAt: Date };
    expect(saved.expiresAt.getTime()).toBeGreaterThan(Date.now() + 50_000);
    expect(saved.expiresAt.getTime()).toBeLessThan(Date.now() + 70_000);
  });

  it('использует REALTIME_PUBLIC_URL, Host запроса и LAN-хост для URL тикета', async () => {
    const lan = setup({ config: { host: '192.168.1.42', port: 3100 } });
    await expect(lan.gateway.issueTicket(viewer)).resolves.toMatchObject({
      url: 'ws://192.168.1.42:3100/ws',
    });
    await expect(
      lan.gateway.issueTicket(viewer, {
        host: '192.168.1.42:3000',
        forwardedProto: 'http',
      }),
    ).resolves.toMatchObject({ url: 'ws://192.168.1.42:3000/ws' });
    await expect(
      lan.gateway.issueTicket(viewer, {
        host: 'maps.example.test',
        forwardedProto: 'https',
      }),
    ).resolves.toMatchObject({ url: 'wss://maps.example.test/ws' });
    const custom = setup({
      config: { realtimePublicUrl: 'wss://api.example.test/ws/' },
    });
    await expect(custom.gateway.issueTicket(viewer)).resolves.toMatchObject({
      url: 'wss://api.example.test/ws',
    });
  });

  it('закрывает соединение с 4401 при недействительном или просроченном тикете', async () => {
    const { gateway, tickets } = setup({ consumed: null });
    const socket = new FakeSocket();
    await gateway.connect('bad-ticket', socket);
    expect(tickets.consume).toHaveBeenCalledWith(sha256('bad-ticket'));
    expect(socket.closeCalls[0]).toEqual({
      code: WS_CLOSE_CODES.invalidTicket,
      reason: 'invalid_ticket',
    });
    expect(gateway.activeConnections()).toBe(0);
  });

  it('подключает по тикету, подписывает на личную комнату и проверяет блокировку', async () => {
    const { gateway } = setup();
    const socket = new FakeSocket();
    await gateway.connect('rt_valid', socket);
    expect(socket.rooms.has(`user:${viewer.id}`)).toBe(true);
    expect(gateway.activeConnections()).toBe(1);

    const blocked = setup({
      consumed: { user_id: viewer.id, role: 'student', is_blocked: true },
    });
    const blockedSocket = new FakeSocket();
    await blocked.gateway.connect('rt_blocked', blockedSocket);
    expect(blockedSocket.closeCalls[0]?.code).toBe(WS_CLOSE_CODES.forbiddenRoom);
  });

  it('закрывает 11-е соединение пользователя с кодом 4429', async () => {
    const { gateway } = setup();
    for (let i = 0; i < 10; i += 1) {
      await gateway.connect(`ticket-${i}`, new FakeSocket());
    }
    const extra = new FakeSocket();
    await gateway.connect('ticket-extra', extra);
    expect(extra.closeCalls[0]?.code).toBe(WS_CLOSE_CODES.tooManyConnections);
    expect(gateway.activeConnections()).toBe(10);
  });

  it('подписывает на разрешённые комнаты, отклоняет чужие user-комнаты кодом 4403', async () => {
    const { gateway } = setup();
    const socket = new FakeSocket();
    await gateway.connect('rt_valid', socket);
    socket.sendMessage({
      op: 'subscribe',
      rooms: ['map:global', `map:${buildingId}`, `marker:${markerId}`],
    });
    await flush();
    expect(socket.rooms.has('map:global')).toBe(true);
    expect(socket.rooms.has(`map:${buildingId}`)).toBe(true);
    expect(socket.rooms.has(`marker:${markerId}`)).toBe(true);

    socket.sendMessage({ op: 'unsubscribe', rooms: ['map:global', `user:${viewer.id}`] });
    await flush();
    expect(socket.rooms.has('map:global')).toBe(false);
    expect(socket.rooms.has(`user:${viewer.id}`)).toBe(true);

    socket.sendMessage({ op: 'subscribe', rooms: ['user:someone-else'] });
    await flush();
    expect(socket.closeCalls.at(-1)?.code).toBe(WS_CLOSE_CODES.forbiddenRoom);

    const badFormat = new FakeSocket();
    await gateway.connect('rt_other', badFormat);
    badFormat.sendMessage({ op: 'subscribe', rooms: ['marker:not-a-uuid'] });
    await flush();
    expect(badFormat.closeCalls.at(-1)?.code).toBe(WS_CLOSE_CODES.forbiddenRoom);
  });

  it('ограничивает 100 комнат на пользователя и 20 сообщений в секунду', async () => {
    const { gateway } = setup();
    const socket = new FakeSocket();
    await gateway.connect('rt_valid', socket);
    const many = Array.from(
      { length: 100 },
      (_, index) => `map:00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    );
    socket.sendMessage({ op: 'subscribe', rooms: many });
    await flush();
    expect(socket.rooms.size).toBe(100);
    socket.sendMessage({
      op: 'subscribe',
      rooms: ['marker:00000000-0000-4000-8000-000000000999'],
    });
    await flush();
    expect(socket.messages().at(-1)).toMatchObject({
      op: 'error',
      code: 'ROOM_LIMIT',
    });

    const spamGateway = setup().gateway;
    const spam = new FakeSocket();
    await spamGateway.connect('rt_spam', spam);
    const now = Date.now();
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(now);
    for (let i = 0; i < 21; i += 1) {
      spam.sendMessage({ op: 'ping' });
    }
    await flush();
    const pongs = spam.messages().filter((message) => message.op === 'pong');
    expect(pongs).toHaveLength(20);
    expect(spam.messages().at(-1)).toMatchObject({
      op: 'error',
      code: 'RATE_LIMITED',
    });
    nowSpy.mockReturnValue(now + 1001);
    spam.sendMessage({ op: 'ping' });
    await flush();
    expect(spam.messages().at(-1)).toMatchObject({ op: 'pong' });
  });

  it('доставляет живые события только в подписанные комнаты и без дублей', async () => {
    const { gateway, eventListener } = setup();
    const subscribed = new FakeSocket();
    const other = new FakeSocket();
    await gateway.connect('rt_1', subscribed);
    await gateway.connect('rt_2', other);
    subscribed.sendMessage({ op: 'subscribe', rooms: ['map:global'] });
    await flush();

    const event = makeEvent({ seq: 10 });
    eventListener()!(event);
    expect(subscribed.messages()).toEqual([
      {
        op: 'event',
        id: event.id,
        seq: 10,
        type: 'marker.created',
        ts: event.occurred_at,
        payload: event.payload,
      },
    ]);
    expect(other.sent).toHaveLength(0);

    eventListener()!(event);
    expect(subscribed.sent).toHaveLength(1);
  });

  it('resume отдаёт пропущенные события пачкой и resync_required при устаревшем seq', async () => {
    const { gateway, realtime } = setup();
    const socket = new FakeSocket();
    await gateway.connect('rt_valid', socket);
    socket.sendMessage({
      op: 'subscribe',
      rooms: ['map:global', `marker:${markerId}`],
    });
    await flush();

    realtime.resume.mockResolvedValueOnce({
      kind: 'events',
      events: [
        makeEvent({ seq: 5, rooms: [`marker:${markerId}`] }),
        makeEvent({ seq: 6, rooms: ['user:someone-else'] }),
        makeEvent({ seq: 7, rooms: ['map:global'], type: 'marker.updated' }),
      ],
    });
    socket.sendMessage({ op: 'resume', since_seq: 4 });
    await flush();
    expect(realtime.resume).toHaveBeenCalledWith(4);
    const events = socket.messages().filter((message) => message.op === 'event');
    expect(events.map((message) => message.seq)).toEqual([5, 7]);

    realtime.resume.mockResolvedValueOnce({
      kind: 'resync_required',
      last_available_seq: 999,
    });
    socket.sendMessage({ op: 'resume', since_seq: 1 });
    await flush();
    expect(socket.messages().at(-1)).toMatchObject({
      op: 'event',
      type: 'resync_required',
      payload: { last_available_seq: 999 },
    });

    socket.sendMessage({ op: 'resume', since_seq: -1 });
    await flush();
    expect(socket.messages().at(-1)).toMatchObject({
      op: 'error',
      code: 'BAD_REQUEST',
    });
  });

  it('не дублирует событие, пришедшее в live-доставке и в resume', async () => {
    const { gateway, eventListener, realtime } = setup();
    const socket = new FakeSocket();
    await gateway.connect('rt_valid', socket);
    socket.sendMessage({ op: 'subscribe', rooms: ['map:global'] });
    await flush();

    const event = makeEvent({ seq: 54 });
    eventListener()!(event);
    expect(socket.messages()).toHaveLength(1);
    realtime.resume.mockResolvedValueOnce({
      kind: 'events',
      events: [event, makeEvent({ seq: 55 })],
    });
    socket.sendMessage({ op: 'resume', since_seq: 53 });
    await flush();
    expect(
      socket.messages().map((message) => (message as { seq?: number }).seq),
    ).toEqual([54, 55]);
  });

  it('heartbeat пингует соединение и закрывает 4408 после 45 секунд тишины', async () => {
    const now = Date.now();
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(now);
    const { gateway } = setup();
    const socket = new FakeSocket();
    await gateway.connect('rt_valid', socket);

    gateway.checkHeartbeats(now + 20_000);
    expect(socket.ping).toHaveBeenCalledTimes(1);
    expect(socket.closeCalls).toHaveLength(0);

    gateway.checkHeartbeats(now + 45_001);
    expect(socket.closeCalls.at(-1)?.code).toBe(WS_CLOSE_CODES.heartbeatTimeout);
    expect(gateway.activeConnections()).toBe(0);
    nowSpy.mockRestore();
  });

  it('при user.blocked доставляет событие и закрывает соединения пользователя', async () => {
    const { gateway, eventListener } = setup();
    const socket = new FakeSocket();
    await gateway.connect('rt_valid', socket);
    eventListener()!(
      makeEvent({
        type: 'user.blocked',
        rooms: [`user:${viewer.id}`],
        payload: { user_id: viewer.id },
      }),
    );
    expect(socket.messages().at(-1)).toMatchObject({ type: 'user.blocked' });
    expect(socket.closeCalls.at(-1)?.code).toBe(WS_CLOSE_CODES.forbiddenRoom);
    expect(gateway.activeConnections()).toBe(0);
  });

  it('принимает реальное WebSocket-соединение по /ws?ticket=...', async () => {
    const server = createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { gateway } = createGatewayHarness({ httpServer: server });
    gateway.onModuleInit();
    gateways.push(gateway);
    gateway.onApplicationBootstrap();
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;

    const client = new WebSocket(`ws://127.0.0.1:${port}/ws?ticket=rt_test`);
    const messages: unknown[] = [];
    await new Promise<void>((resolve, reject) => {
      client.on('open', () => resolve());
      client.on('error', reject);
    });
    client.on('message', (data) => {
      messages.push(JSON.parse(data.toString()) as unknown);
    });
    client.send(JSON.stringify({ op: 'ping' }));
    await vi.waitFor(() => {
      expect(messages).toContainEqual({ op: 'pong' });
    });
    client.close();
    await new Promise<void>((resolve) => {
      client.on('close', () => resolve());
      if (client.readyState === WebSocket.CLOSED) resolve();
    });
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
});

describe('RealtimeService.resume', () => {
  function createService() {
    const db = { query: vi.fn() };
    const service = new RealtimeServiceImpl(db as unknown as DatabaseService);
    return { db, service };
  }

  it('возвращает пропущенные события из буфера', async () => {
    const { db, service } = createService();
    db.query
      .mockResolvedValueOnce({ rows: [{ min_seq: '5', max_seq: '10' }] })
      .mockResolvedValueOnce({
        rows: [
          {
            seq: '6',
            id: 'evt_6',
            type: 'marker.created',
            rooms: ['map:global'],
            payload: { id: markerId },
            occurred_at: '2026-12-17T10:00:00Z',
          },
        ],
      });
    const result = await service.resume(5);
    expect(result).toEqual({
      kind: 'events',
      events: [
        {
          seq: 6,
          id: 'evt_6',
          type: 'marker.created',
          rooms: ['map:global'],
          payload: { id: markerId },
          occurred_at: '2026-12-17T10:00:00.000Z',
        },
      ],
    });
    expect(db.query).toHaveBeenLastCalledWith(
      expect.stringContaining('WHERE seq > $1'),
      [5, 5],
    );
  });

  it('требует resync при устаревшем или будущем seq', async () => {
    const { db, service } = createService();
    db.query.mockResolvedValueOnce({ rows: [{ min_seq: '50', max_seq: '100' }] });
    await expect(service.resume(10)).resolves.toEqual({
      kind: 'resync_required',
      last_available_seq: 100,
    });

    db.query.mockResolvedValueOnce({ rows: [{ min_seq: '50', max_seq: '100' }] });
    await expect(service.resume(101)).resolves.toEqual({
      kind: 'resync_required',
      last_available_seq: 100,
    });
  });

  it('возвращает пустой список при пустом буфере или актуальном seq', async () => {
    const { db, service } = createService();
    db.query.mockResolvedValueOnce({ rows: [{ min_seq: null, max_seq: null }] });
    await expect(service.resume(0)).resolves.toEqual({ kind: 'events', events: [] });

    db.query.mockResolvedValueOnce({ rows: [{ min_seq: '50', max_seq: '100' }] });
    await expect(service.resume(100)).resolves.toEqual({
      kind: 'events',
      events: [],
    });
  });
});
