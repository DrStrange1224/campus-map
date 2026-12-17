import { Injectable } from '@nestjs/common';
import { hash, verify, type Options } from '@node-rs/argon2';

const ARGON2_OPTIONS: Options = {
  algorithm: 2, // Argon2id
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
};

/** Хеширование и проверка паролей Argon2id (ADR-004, NFR-05). */
@Injectable()
export class PasswordHasher {
  hash(password: string): Promise<string> {
    return hash(password, ARGON2_OPTIONS);
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  }
}
