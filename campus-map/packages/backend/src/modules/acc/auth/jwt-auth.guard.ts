import {
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { AccessTokenPayload } from '@campus-map/shared';
import { AppException } from '../../../common/http/app-exception';
import {
  IS_PUBLIC_KEY,
} from '../../../common/auth/public.decorator';
import type { AuthenticatedRequest } from '../../../common/auth/current-viewer.decorator';
import { AuthRepository } from './auth.repository';

/**
 * Глобальная проверка доступа: Bearer JWT + активная сессия + отсутствие блокировки.
 * Проверка по БД нужна для немедленного действия блокировки и отзыва сессий (FR-02, FR-18).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(AuthRepository) private readonly repo: AuthRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.header('authorization');
    if (!authorization) {
      throw new AppException('TOKEN_INVALID', { detail: 'Требуется заголовок Authorization' });
    }

    const [scheme, token] = authorization.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new AppException('TOKEN_INVALID', { detail: 'Ожидается Bearer-токен' });
    }

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch (error) {
      if (error instanceof Error && error.name === 'TokenExpiredError') {
        throw new AppException('TOKEN_EXPIRED', { detail: 'Access-токен истёк' });
      }
      throw new AppException('TOKEN_INVALID', { detail: 'Недействительный access-токен' });
    }

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.sid !== 'string' ||
      typeof payload.role !== 'string'
    ) {
      throw new AppException('TOKEN_INVALID', { detail: 'Повреждён payload токена' });
    }

    const state = await this.repo.findSessionViewer(payload.sub, payload.sid);
    if (!state) {
      throw new AppException('TOKEN_INVALID', { detail: 'Сессия не найдена' });
    }
    if (state.session_revoked_at !== null) {
      throw new AppException('TOKEN_INVALID', { detail: 'Сессия отозвана' });
    }
    if (new Date(state.session_expires_at).getTime() <= Date.now()) {
      throw new AppException('TOKEN_EXPIRED', { detail: 'Срок сессии истёк' });
    }
    if (state.is_blocked) {
      throw new AppException('USER_BLOCKED', { detail: 'Пользователь заблокирован' });
    }

    request.viewer = {
      id: payload.sub,
      role: state.role,
      session_id: payload.sid,
    };
    return true;
  }
}
