import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { RATE_LIMITS } from '@campus-map/shared';

export type RateLimitKind = 'read' | 'write';

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retry_after_seconds: number;
}

const WINDOW_MS = 60_000;
const SWEEP_THRESHOLD = 10_000;

/**
 * Скользящее окно 60 секунд по пользователю и классу операции.
 * Состояние локальное для процесса (PoC); при горизонтальном
 * масштабировании заменяется на общий счётчик (Redis).
 */
@Injectable()
export class RateLimitService implements OnModuleDestroy {
  private readonly buckets = new Map<string, number[]>();
  private operations = 0;

  limitFor(kind: RateLimitKind): number {
    return kind === 'write'
      ? RATE_LIMITS.writesPerMinutePerUser
      : RATE_LIMITS.readsPerMinutePerUser;
  }

  consume(
    userId: string,
    kind: RateLimitKind,
    now = Date.now(),
  ): RateLimitDecision {
    const limit = this.limitFor(kind);
    const key = `${userId}:${kind}`;
    const windowStart = now - WINDOW_MS;
    const timestamps = (this.buckets.get(key) ?? []).filter(
      (timestamp) => timestamp > windowStart,
    );
    if (timestamps.length >= limit) {
      const oldest = timestamps[0] ?? now;
      const retryAfterMs = Math.max(0, oldest + WINDOW_MS - now);
      this.buckets.set(key, timestamps);
      return {
        allowed: false,
        limit,
        remaining: 0,
        retry_after_seconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
      };
    }
    timestamps.push(now);
    this.buckets.set(key, timestamps);
    this.maybeSweep(now);
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - timestamps.length),
      retry_after_seconds: 0,
    };
  }

  /** Сброс состояния (используется в тестах). */
  reset(): void {
    this.buckets.clear();
  }

  onModuleDestroy(): void {
    this.buckets.clear();
  }

  private maybeSweep(now: number): void {
    this.operations += 1;
    if (this.buckets.size < SWEEP_THRESHOLD && this.operations % 10_000 !== 0) {
      return;
    }
    const windowStart = now - WINDOW_MS;
    for (const [key, timestamps] of this.buckets) {
      const fresh = timestamps.filter((timestamp) => timestamp > windowStart);
      if (fresh.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, fresh);
      }
    }
  }
}
