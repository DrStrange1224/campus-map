import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { of } from 'rxjs';
import type { Viewer } from '@campus-map/shared';
import { RateLimitInterceptor, rateLimitKindForMethod } from '../src/common/rate-limit/rate-limit.interceptor';
import { RateLimitService } from '../src/common/rate-limit/rate-limit.service';

const viewer: Viewer = {
  id: '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e70',
  role: 'student',
  session_id: '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c71',
};

function makeContext(method: string, hasViewer = true): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({
        method,
        viewer: hasViewer ? viewer : undefined,
      }),
    }),
  } as unknown as ExecutionContext;
}

function makeNext(): CallHandler {
  return { handle: vi.fn(() => of('ok')) };
}

describe('RateLimitService', () => {
  it('пропускает 30 записей в минуту и считает Retry-After для следующей', () => {
    const service = new RateLimitService();
    const start = 1_000_000;
    for (let i = 0; i < 30; i += 1) {
      const decision = service.consume(viewer.id, 'write', start + i * 100);
      expect(decision.allowed).toBe(true);
    }
    const denied = service.consume(viewer.id, 'write', start + 5000);
    expect(denied.allowed).toBe(false);
    expect(denied.retry_after_seconds).toBeGreaterThan(0);
    expect(denied.retry_after_seconds).toBeLessThanOrEqual(60);

    const later = service.consume(viewer.id, 'write', start + 60_001);
    expect(later.allowed).toBe(true);
  });

  it('ведёт раздельные лимиты чтений и записей и изолирует пользователей', () => {
    const service = new RateLimitService();
    const now = 2_000_000;
    for (let i = 0; i < 300; i += 1) {
      expect(service.consume(viewer.id, 'read', now).allowed).toBe(true);
    }
    expect(service.consume(viewer.id, 'read', now).allowed).toBe(false);
    expect(service.consume(viewer.id, 'write', now).allowed).toBe(true);
    expect(service.consume('another-user', 'read', now).allowed).toBe(true);
  });

  it('находит момент, когда окно освобождает квоту', () => {
    const service = new RateLimitService();
    const start = 5_000_000;
    for (let i = 0; i < 300; i += 1) {
      service.consume(viewer.id, 'read', start);
    }
    const denied = service.consume(viewer.id, 'read', start + 1000);
    expect(denied.allowed).toBe(false);
    expect(denied.retry_after_seconds).toBe(59);
    expect(service.consume(viewer.id, 'read', start + 60_000).allowed).toBe(true);
  });
});

describe('RateLimitInterceptor', () => {
  it('определяет класс операции по HTTP-методу', () => {
    expect(rateLimitKindForMethod('GET')).toBe('read');
    expect(rateLimitKindForMethod('HEAD')).toBe('read');
    expect(rateLimitKindForMethod('POST')).toBe('write');
    expect(rateLimitKindForMethod('PATCH')).toBe('write');
    expect(rateLimitKindForMethod('DELETE')).toBe('write');
    expect(rateLimitKindForMethod('OPTIONS')).toBeNull();
  });

  it('пропускает публичные запросы без viewer', async () => {
    const rateLimits = new RateLimitService();
    const consumeSpy = vi.spyOn(rateLimits, 'consume');
    const interceptor = new RateLimitInterceptor(rateLimits);
    const next = makeNext();
    await new Promise<void>((resolve) => {
      interceptor.intercept(makeContext('POST', false), next).subscribe(() => resolve());
    });
    expect(consumeSpy).not.toHaveBeenCalled();
    expect(next.handle).toHaveBeenCalled();
  });

  it('возвращает 429 RATE_LIMITED с Retry-After при превышении записи', () => {
    const rateLimits = new RateLimitService();
    const interceptor = new RateLimitInterceptor(rateLimits);
    const next = makeNext();
    for (let i = 0; i < 30; i += 1) {
      interceptor.intercept(makeContext('POST'), next);
    }
    try {
      interceptor.intercept(makeContext('POST'), next);
      throw new Error('expected rate limit exception');
    } catch (error) {
      expect(error).toMatchObject({
        code: 'RATE_LIMITED',
        getStatus: expect.any(Function),
        retryAfterSeconds: expect.any(Number),
      });
      const exception = error as { getStatus: () => number; retryAfterSeconds: number };
      expect(exception.getStatus()).toBe(429);
      expect(exception.retryAfterSeconds).toBeGreaterThan(0);
    }
  });
});
