import { Inject, Injectable } from '@nestjs/common';
import type { PoolClient, QueryResultRow } from 'pg';
import {
  AUTH_POLICY,
  type PrivacySettingsDto,
  type Role,
} from '@campus-map/shared';
import { DatabaseService } from '../../../database/database.service';

export type UserRecord = {
  id: string;
  username: string;
  password_hash: string;
  display_name: string;
  faculty: string | null;
  course: number | null;
  avatar_url: string | null;
  role: Role;
  privacy_settings: PrivacySettingsDto;
  is_blocked: boolean;
  created_at: Date;
  updated_at: Date;
};

export type SessionRecord = {
  id: string;
  user_id: string;
  refresh_token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Date;
};

export type LoginSecurityRecord = {
  failed_attempts: number;
  locked_until: Date | null;
};

export type RotateSessionResult =
  | { status: 'rotated'; session: SessionRecord; user: UserRecord }
  | { status: 'invalid' }
  | { status: 'expired' }
  | { status: 'reused' }
  | { status: 'blocked' };

export type SessionViewerState = {
  role: Role;
  is_blocked: boolean;
  session_revoked_at: Date | null;
  session_expires_at: Date;
};

function requireRow<T>(rows: T[], context: string): T {
  const row = rows[0];
  if (!row) throw new Error(`Expected database row for ${context}`);
  return row;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

@Injectable()
export class AuthRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async findUserByUsername(username: string): Promise<UserRecord | null> {
    const result = await this.db.query<UserRecord>(
      'SELECT * FROM users WHERE username = $1',
      [username],
    );
    return result.rows[0] ?? null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    const result = await this.db.query<UserRecord>('SELECT * FROM users WHERE id = $1', [id]);
    return result.rows[0] ?? null;
  }

  async touchLastSeen(userId: string): Promise<void> {
    await this.db.query('UPDATE users SET last_seen_at = now() WHERE id = $1', [userId]);
  }

  async createUserWithSession(input: {
    username: string;
    password_hash: string;
    display_name: string;
    refresh_token_hash: string;
    expires_at: Date;
  }): Promise<{ user: UserRecord; session: SessionRecord }> {
    return this.db.withTransaction(async (client) => {
      const userResult = await client.query<UserRecord>(
        `INSERT INTO users (username, password_hash, display_name)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [input.username, input.password_hash, input.display_name],
      );
      const user = requireRow(userResult.rows, 'user insert');
      const sessionResult = await client.query<SessionRecord>(
        `INSERT INTO sessions (user_id, refresh_token_hash, expires_at)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [user.id, input.refresh_token_hash, input.expires_at],
      );
      return { user, session: requireRow(sessionResult.rows, 'session insert') };
    });
  }

  async createSession(
    userId: string,
    refreshTokenHash: string,
    expiresAt: Date,
  ): Promise<SessionRecord> {
    const result = await this.db.query<SessionRecord>(
      `INSERT INTO sessions (user_id, refresh_token_hash, expires_at)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [userId, refreshTokenHash, expiresAt],
    );
    return requireRow(result.rows, 'session create');
  }

  async rotateSession(
    oldHash: string,
    newHash: string,
    newExpiresAt: Date,
  ): Promise<RotateSessionResult> {
    return this.db.withTransaction(async (client) => {
      const existingResult = await client.query<SessionRecord>(
        'SELECT * FROM sessions WHERE refresh_token_hash = $1 FOR UPDATE',
        [oldHash],
      );
      const existing = existingResult.rows[0];
      if (!existing) return { status: 'invalid' };

      if (existing.revoked_at !== null) {
        await client.query(
          'UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
          [existing.user_id],
        );
        return { status: 'reused' };
      }

      if (toDate(existing.expires_at).getTime() <= Date.now()) {
        await client.query(
          'UPDATE sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL',
          [existing.id],
        );
        return { status: 'expired' };
      }

      await client.query('UPDATE sessions SET revoked_at = now() WHERE id = $1', [existing.id]);

      const userResult = await client.query<UserRecord>('SELECT * FROM users WHERE id = $1', [
        existing.user_id,
      ]);
      const user = requireRow(userResult.rows, 'user of session');
      if (user.is_blocked) {
        await client.query(
          'UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
          [user.id],
        );
        return { status: 'blocked' };
      }

      const newSessionResult = await client.query<SessionRecord>(
        `INSERT INTO sessions (user_id, refresh_token_hash, expires_at)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [user.id, newHash, newExpiresAt],
      );
      return {
        status: 'rotated',
        user,
        session: requireRow(newSessionResult.rows, 'session rotate'),
      };
    });
  }

  async revokeSessionByRefreshHash(refreshTokenHash: string): Promise<void> {
    await this.db.query(
      `UPDATE sessions
       SET revoked_at = now()
       WHERE refresh_token_hash = $1 AND revoked_at IS NULL`,
      [refreshTokenHash],
    );
  }

  async getLoginSecurity(userId: string): Promise<LoginSecurityRecord | null> {
    const result = await this.db.query<LoginSecurityRecord>(
      `SELECT failed_attempts, locked_until
       FROM user_login_security
       WHERE user_id = $1`,
      [userId],
    );
    return result.rows[0] ?? null;
  }

  async recordFailedLogin(userId: string): Promise<LoginSecurityRecord> {
    return this.db.withTransaction(async (client) => {
      await client.query(
        `UPDATE user_login_security
         SET failed_attempts = 0, locked_until = NULL, updated_at = now()
         WHERE user_id = $1 AND locked_until IS NOT NULL AND locked_until <= now()`,
        [userId],
      );

      const incrementResult = await client.query<LoginSecurityRecord>(
        `INSERT INTO user_login_security (user_id, failed_attempts, locked_until, updated_at)
         VALUES ($1, 1, NULL, now())
         ON CONFLICT (user_id) DO UPDATE
         SET failed_attempts = user_login_security.failed_attempts + 1,
             updated_at = now()
         RETURNING failed_attempts, locked_until`,
        [userId],
      );
      const row = requireRow(incrementResult.rows, 'failed login increment');

      if (row.failed_attempts < AUTH_POLICY.maxFailedLogins) {
        return row;
      }

      const lockResult = await client.query<{ locked_until: Date }>(
        `UPDATE user_login_security
         SET locked_until = now() + make_interval(mins => $2),
             updated_at = now()
         WHERE user_id = $1
         RETURNING locked_until`,
        [userId, AUTH_POLICY.lockDurationMinutes],
      );
      return {
        failed_attempts: row.failed_attempts,
        locked_until: requireRow(lockResult.rows, 'account lock').locked_until,
      };
    });
  }

  async resetLoginSecurity(userId: string): Promise<void> {
    await this.db.query(
      `INSERT INTO user_login_security (user_id, failed_attempts, locked_until, updated_at)
       VALUES ($1, 0, NULL, now())
       ON CONFLICT (user_id) DO UPDATE
       SET failed_attempts = 0, locked_until = NULL, updated_at = now()`,
      [userId],
    );
  }

  async consumeIpLoginAttempt(
    ip: string,
  ): Promise<{ attempts: number; window_started_at: Date }> {
    const result = await this.db.query<{ attempts: number; window_started_at: Date }>(
      `INSERT INTO login_rate_limits (ip, window_started_at, attempts)
       VALUES ($1, now(), 1)
       ON CONFLICT (ip) DO UPDATE
       SET attempts = CASE
             WHEN login_rate_limits.window_started_at <= now() - interval '1 minute' THEN 1
             ELSE login_rate_limits.attempts + 1
           END,
           window_started_at = CASE
             WHEN login_rate_limits.window_started_at <= now() - interval '1 minute' THEN now()
             ELSE login_rate_limits.window_started_at
           END
       RETURNING attempts, window_started_at`,
      [ip],
    );
    return requireRow(result.rows, 'login ip rate limit');
  }

  async findSessionViewer(userId: string, sessionId: string): Promise<SessionViewerState | null> {
    const result = await this.db.query<SessionViewerState>(
      `SELECT u.role, u.is_blocked, s.revoked_at AS session_revoked_at,
              s.expires_at AS session_expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = $1 AND s.user_id = $2`,
      [sessionId, userId],
    );
    return result.rows[0] ?? null;
  }

  async updatePasswordAndRevokeOtherSessions(
    userId: string,
    passwordHash: string,
    keepSessionId: string,
  ): Promise<void> {
    await this.db.withTransaction(async (client: PoolClient) => {
      await client.query('UPDATE users SET password_hash = $2 WHERE id = $1', [
        userId,
        passwordHash,
      ]);
      await client.query(
        `UPDATE sessions
         SET revoked_at = now()
         WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL`,
        [userId, keepSessionId],
      );
    });
  }
}

export type AuthRepositoryRow = QueryResultRow;
