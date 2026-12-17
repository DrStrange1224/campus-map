import { Inject, Injectable } from '@nestjs/common';
import type { Role } from '@campus-map/shared';
import { DatabaseService } from '../../database/database.service';

export type ConsumedTicket = {
  user_id: string;
  role: Role;
  is_blocked: boolean;
};

@Injectable()
export class RealtimeTicketsRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async create(input: {
    ticketHash: string;
    userId: string;
    role: Role;
    expiresAt: Date;
  }): Promise<void> {
    await this.db.query(
      `INSERT INTO realtime_tickets (ticket_hash, user_id, role, expires_at)
       VALUES ($1, $2::uuid, $3, $4)`,
      [input.ticketHash, input.userId, input.role, input.expiresAt],
    );
  }

  /**
   * Атомарно «сжигает» тикет: одноразовый, срок действия проверяется в БД.
   * Возвращает актуальную роль и признак блокировки пользователя.
   */
  async consume(ticketHash: string): Promise<ConsumedTicket | null> {
    const result = await this.db.query<ConsumedTicket>(
      `UPDATE realtime_tickets t
       SET used_at = now()
       FROM users u
       WHERE t.ticket_hash = $1
         AND t.used_at IS NULL
         AND t.expires_at > now()
         AND u.id = t.user_id
       RETURNING t.user_id, u.role, u.is_blocked`,
      [ticketHash],
    );
    return result.rows[0] ?? null;
  }

  async purgeExpired(): Promise<void> {
    await this.db.query('DELETE FROM realtime_tickets WHERE expires_at < now()');
  }
}
