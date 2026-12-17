import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import {
  REALTIME_POLICY,
  type DomainEvent,
  type RealtimeEventPayload,
  type RealtimeEventPayloads,
  type RealtimeEventType,
  type RealtimeRoom,
} from '@campus-map/shared';
import { DatabaseService } from '../../database/database.service';

export type RealtimeEventListener = (event: DomainEvent) => void;

export type ResumeResult =
  | { kind: 'events'; events: DomainEvent[] }
  | { kind: 'resync_required'; last_available_seq: number };

/**
 * Хранит доменные события в БД (монотонный seq для resume) и рассылает их
 * локальным подписчикам (WebSocket-шлюз).
 */
@Injectable()
export class RealtimeService {
  private readonly emitter = new EventEmitter();
  private localSeq = 0;

  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {
    this.emitter.setMaxListeners(100);
  }

  onEvent(listener: RealtimeEventListener): () => void {
    this.emitter.on('event', listener);
    return () => this.emitter.off('event', listener);
  }

  async publish<T extends RealtimeEventType>(
    type: T,
    rooms: RealtimeRoom[],
    payload: RealtimeEventPayload<T>,
  ): Promise<DomainEvent<T>> {
    const id = `evt_${randomUUID().replace(/-/g, '')}`;
    const result = await this.db.query<{ seq: string | number; occurred_at: Date | string }>(
      `INSERT INTO realtime_events (id, type, rooms, payload)
       VALUES ($1, $2, $3, $4)
       RETURNING seq, occurred_at`,
      [id, type, rooms, JSON.stringify(payload)],
    );
    const row = result.rows[0];
    const occurredAt = row
      ? new Date(row.occurred_at).toISOString()
      : new Date().toISOString();
    const seq = row ? Number(row.seq) : ++this.localSeq;
    const event: DomainEvent<T> = {
      id,
      seq,
      type,
      occurred_at: occurredAt,
      rooms,
      payload,
    };
    this.emitter.emit('event', event);
    return event;
  }

  async eventsSince(sinceSeq: number, limit = 1000): Promise<DomainEvent[]> {
    const result = await this.db.query<{
      seq: string | number;
      id: string;
      type: RealtimeEventType;
      rooms: RealtimeRoom[];
      payload: RealtimeEventPayloads[RealtimeEventType];
      occurred_at: Date | string;
    }>(
      `SELECT seq, id, type, rooms, payload, occurred_at
       FROM realtime_events
       WHERE seq > $1
       ORDER BY seq
       LIMIT $2`,
      [sinceSeq, limit],
    );
    return result.rows.map((row) => ({
      id: row.id,
      seq: Number(row.seq),
      type: row.type,
      occurred_at: new Date(row.occurred_at).toISOString(),
      rooms: row.rooms,
      payload: row.payload,
    }));
  }

  async lastSeq(): Promise<number> {
    const result = await this.db.query<{ seq: string | number | null }>(
      'SELECT max(seq) AS seq FROM realtime_events',
    );
    return Number(result.rows[0]?.seq ?? 0);
  }

  /**
   * Возвращает пропущенные события после sinceSeq либо признак resync_required,
   * если sinceSeq старше буфера (15 минут и не менее 10 000 последних событий).
   */
  async resume(sinceSeq: number): Promise<ResumeResult> {
    const windowResult = await this.db.query<{
      min_seq: string | number | null;
      max_seq: string | number | null;
    }>(
      `WITH last_events AS (
         SELECT seq FROM realtime_events ORDER BY seq DESC LIMIT $1::int
       ),
       retained AS (
         SELECT seq FROM realtime_events
         WHERE occurred_at >= now() - ($2::double precision * interval '1 millisecond')
         UNION
         SELECT seq FROM last_events
       )
       SELECT min(seq) AS min_seq, max(seq) AS max_seq FROM retained`,
      [
        REALTIME_POLICY.sequenceBufferMinEvents,
        REALTIME_POLICY.sequenceBufferTtlMs,
      ],
    );
    const row = windowResult.rows[0];
    if (row?.min_seq == null || row.max_seq == null) {
      return { kind: 'events', events: [] };
    }
    const minSeq = Number(row.min_seq);
    const maxSeq = Number(row.max_seq);
    if (sinceSeq > maxSeq || sinceSeq < minSeq - 1) {
      return { kind: 'resync_required', last_available_seq: maxSeq };
    }
    if (sinceSeq === maxSeq) {
      return { kind: 'events', events: [] };
    }
    const events = await this.eventsSince(sinceSeq, maxSeq - sinceSeq);
    return { kind: 'events', events };
  }
}
