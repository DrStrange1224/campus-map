import { Inject, Injectable } from '@nestjs/common';
import type { PrivacySettingsDto, Role } from '@campus-map/shared';
import { DatabaseService } from '../../database/database.service';
import type { UserRecord } from './auth/auth.repository';

export type PublicUserRecord = UserRecord & {
  last_seen_at: Date | null;
};

export type UpdateUserInput = {
  display_name?: string;
  faculty?: string | null;
  course?: number | null;
  avatar_url?: string | null;
  privacy_settings?: PrivacySettingsDto;
};

@Injectable()
export class UsersRepository {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async findById(id: string): Promise<PublicUserRecord | null> {
    const result = await this.db.query<PublicUserRecord>(
      `SELECT id, username, password_hash, display_name, faculty, course,
              avatar_url, role, privacy_settings, is_blocked,
              created_at, updated_at, last_seen_at
       FROM users WHERE id = $1`,
      [id],
    );
    return result.rows[0] ?? null;
  }

  async update(id: string, input: UpdateUserInput): Promise<PublicUserRecord | null> {
    const sets: string[] = [];
    const params: unknown[] = [id];
    const add = (column: string, value: unknown): void => {
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    };

    if (input.display_name !== undefined) add('display_name', input.display_name);
    if (input.faculty !== undefined) add('faculty', input.faculty);
    if (input.course !== undefined) add('course', input.course);
    if (input.avatar_url !== undefined) add('avatar_url', input.avatar_url);
    if (input.privacy_settings !== undefined) {
      add('privacy_settings', JSON.stringify(input.privacy_settings));
    }

    if (sets.length === 0) return this.findById(id);

    const result = await this.db.query<PublicUserRecord>(
      `UPDATE users SET ${sets.join(', ')} WHERE id = $1
       RETURNING id, username, password_hash, display_name, faculty, course,
                 avatar_url, role, privacy_settings, is_blocked,
                 created_at, updated_at, last_seen_at`,
      params,
    );
    return result.rows[0] ?? null;
  }

  async updateRole(id: string, role: Role): Promise<PublicUserRecord | null> {
    const result = await this.db.query<PublicUserRecord>(
      `UPDATE users SET role = $2 WHERE id = $1
       RETURNING id, username, password_hash, display_name, faculty, course,
                 avatar_url, role, privacy_settings, is_blocked,
                 created_at, updated_at, last_seen_at`,
      [id, role],
    );
    return result.rows[0] ?? null;
  }
}
