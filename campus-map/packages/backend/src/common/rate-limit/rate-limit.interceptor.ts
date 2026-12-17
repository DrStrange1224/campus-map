import {
  Inject,
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import type { Request } from 'express';
import type { AuthenticatedRequest } from '../auth/current-viewer.decorator';
import { AppException } from '../http/app-exception';
import { RateLimitService, type RateLimitKind } from './rate-limit.service';

const WRITE_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);
const READ_METHODS = new Set(['GET', 'HEAD']);

export function rateLimitKindForMethod(method: string): RateLimitKind | null {
  const normalized = method.toUpperCase();
  if (WRITE_METHODS.has(normalized)) return 'write';
  if (READ_METHODS.has(normalized)) return 'read';
  return null;
}

/**
 * Сквозной лимит частоты: 30 записей/мин и 300 чтений/мин на пользователя.
 * Выполняется после JwtAuthGuard, поэтому viewer уже установлен; публичные
 * маршруты (вход/регистрация/подписанные ссылки) имеют собственные лимиты.
 */
@Injectable()
export class RateLimitInterceptor implements NestInterceptor {
  constructor(
    @Inject(RateLimitService) private readonly rateLimits: RateLimitService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request & Partial<AuthenticatedRequest>>();
    const viewer = (request as AuthenticatedRequest).viewer;
    const method = request.method ?? 'GET';
    const kind = rateLimitKindForMethod(method);
    if (!viewer || !kind) {
      return next.handle();
    }
    const decision = this.rateLimits.consume(viewer.id, kind);
    if (!decision.allowed) {
      throw new AppException('RATE_LIMITED', {
        detail: `Превышен лимит ${kind === 'write' ? 'записей' : 'чтений'} в минуту`,
        retryAfterSeconds: decision.retry_after_seconds,
      });
    }
    return next.handle();
  }
}
