import 'reflect-metadata';
import { createHash } from 'node:crypto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { AccessTokenPayload, RequestContext, Viewer } from '@campus-map/shared';
import { AppException } from '../src/common/http/app-exception';
import type { AuthRepository, SessionRecord, UserRecord } from '../src/modules/acc/auth/auth.repository';
import { AuthService } from '../src/modules/acc/auth/auth.service';
import type { CaptchaVerifier } from '../src/modules/acc/auth/captcha-verifier';
import { JwtAuthGuard } from '../src/modules/acc/auth/jwt-auth.guard';
import { PasswordHasher } from '../src/modules/acc/auth/password-hasher.service';
import type { AuthenticatedRequest } from '../src/common/auth/current-viewer.decorator';

const JWT_SECRET = 'test-secret-0123456789-0123456789-0123456789';
const USER_ID = '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e70';
const SESSION_ID = '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e71';
const now = new Date('2026-12-17T12:00:00.000Z');

function makeUser(overrides: Partial<UserRecord> = {}): UserRecord {
  return {
    id: USER_ID,
    username: 'student',
    password_hash: 'hash',
    display_name: 'Студент',
    faculty: null,
    course: null,
    avatar_url: null,
    role: 'student',
    privacy_settings: {
      show_faculty: false,
      show_course: false,
      show_activity: false,
    },
    is_blocked: false,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

function makeSession(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id: SESSION_ID,
    user_id: USER_ID,
    refresh_token_hash: 'hash',
    expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    revoked_at: null,
    created_at: now,
    ...overrides,
  };
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function createAuthHarness() {
  const repo = {
    createUserWithSession: vi.fn(),
    findUserByUsername: vi.fn(),
    findUserById: vi.fn(),
    getLoginSecurity: vi.fn(),
    recordFailedLogin: vi.fn(),
    resetLoginSecurity: vi.fn(),
    touchLastSeen: vi.fn().mockResolvedValue(undefined),
    consumeIpLoginAttempt: vi.fn().mockResolvedValue({
      attempts: 1,
      window_started_at: new Date(),
    }),
    createSession: vi.fn(),
    rotateSession: vi.fn(),
    revokeSessionByRefreshHash: vi.fn(),
    updatePasswordAndRevokeOtherSessions: vi.fn(),
    findSessionViewer: vi.fn(),
  };
  const hasher = new PasswordHasher();
  const jwt = new JwtService({ secret: JWT_SECRET });
  const captcha: CaptchaVerifier = { verify: vi.fn().mockResolvedValue(true) };
  const service = new AuthService(
    repo as unknown as AuthRepository,
    hasher,
    jwt,
    captcha,
  );
  const ctx: RequestContext = {
    request_id: 'req_test',
    ip: '192.168.1.10',
    user_agent: 'vitest',
  };
  return { repo, hasher, jwt, captcha, service, ctx };
}

describe('AuthService', () => {
  let correctHash: string;

  beforeAll(async () => {
    correctHash = await new PasswordHasher().hash('correct-password');
  });

  it('регистрирует пользователя: нормализует username, хранит только хеши и выдаёт пару токенов', async () => {
    const { repo, hasher, jwt, service, ctx } = createAuthHarness();
    let storedPasswordHash = '';

    repo.createUserWithSession.mockImplementation(async (input) => {
      storedPasswordHash = input.password_hash;
      return {
        user: makeUser({
          username: input.username,
          display_name: input.display_name,
          password_hash: input.password_hash,
        }),
        session: makeSession({ refresh_token_hash: input.refresh_token_hash }),
      };
    });

    const result = await service.register(
      { username: 'Ivan.Petrov', password: 'strong-password', display_name: ' Иван ' },
      ctx,
    );

    expect(repo.createUserWithSession).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'ivan.petrov',
        display_name: 'Иван',
      }),
    );
    expect(storedPasswordHash).not.toBe('strong-password');
    expect(await hasher.verify(storedPasswordHash, 'strong-password')).toBe(true);
    expect(result.user).toMatchObject({
      id: USER_ID,
      username: 'ivan.petrov',
      display_name: 'Иван',
      is_official: false,
    });
    expect(result.token_type).toBe('Bearer');
    expect(result.expires_in).toBe(900);
    expect(result.refresh_token.length).toBeGreaterThan(32);
    expect(repo.createUserWithSession.mock.calls[0]?.[0].refresh_token_hash).toBe(
      sha256(result.refresh_token),
    );

    const payload = await jwt.verifyAsync<AccessTokenPayload>(result.access_token);
    expect(payload.sub).toBe(USER_ID);
    expect(payload.role).toBe('student');
    expect(payload.sid).toBe(SESSION_ID);
  });

  it('отклоняет слабый пароль и некорректный username', async () => {
    const { repo, service, ctx } = createAuthHarness();

    await expect(
      service.register({ username: 'validname', password: 'short' }, ctx),
    ).rejects.toMatchObject({ code: 'WEAK_PASSWORD', status: 422 });
    await expect(
      service.register({ username: 'A', password: 'strong-password' }, ctx),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 422 });
    expect(repo.createUserWithSession).not.toHaveBeenCalled();
  });

  it('преобразует конфликт уникальности username в USERNAME_TAKEN', async () => {
    const { repo, service, ctx } = createAuthHarness();
    repo.createUserWithSession.mockRejectedValue(
      Object.assign(new Error('duplicate key'), { code: '23505' }),
    );

    await expect(
      service.register({ username: 'taken', password: 'strong-password' }, ctx),
    ).rejects.toMatchObject({ code: 'USERNAME_TAKEN', status: 409 });
  });

  it('успешно выполняет вход и сбрасывает счётчик неудач', async () => {
    const { repo, service, ctx } = createAuthHarness();
    repo.findUserByUsername.mockResolvedValue(
      makeUser({ username: 'student', password_hash: correctHash }),
    );
    repo.getLoginSecurity.mockResolvedValue(null);
    repo.createSession.mockImplementation(async (userId, refreshHash, expiresAt) =>
      makeSession({
        user_id: userId,
        refresh_token_hash: refreshHash,
        expires_at: expiresAt,
      }),
    );

    const result = await service.login(
      { username: 'Student', password: 'correct-password' },
      ctx,
    );

    expect(result.user.id).toBe(USER_ID);
    expect(result.access_token).toBeTruthy();
    expect(repo.resetLoginSecurity).toHaveBeenCalledWith(USER_ID);
    expect(repo.createSession).toHaveBeenCalledWith(
      USER_ID,
      sha256(result.refresh_token),
      expect.any(Date),
    );
  });

  it('требует капчу после 100 попыток входа в минуту с одного IP', async () => {
    const { repo, captcha, service, ctx } = createAuthHarness();
    repo.consumeIpLoginAttempt.mockResolvedValue({
      attempts: 100,
      window_started_at: new Date(),
    });

    await expect(
      service.login({ username: 'student', password: 'correct-password' }, ctx),
    ).rejects.toMatchObject({ code: 'CAPTCHA_REQUIRED', status: 429 });
    expect(repo.findUserByUsername).not.toHaveBeenCalled();

    repo.findUserByUsername.mockResolvedValue(
      makeUser({ password_hash: correctHash }),
    );
    repo.getLoginSecurity.mockResolvedValue(null);
    repo.createSession.mockImplementation(async () => makeSession());

    await service.login(
      { username: 'student', password: 'correct-password', captcha_token: 'token' },
      ctx,
    );
    expect(captcha.verify).toHaveBeenCalledWith('token', ctx);
  });

  it('возвращает 423 ACCOUNT_LOCKED после 5 неверных попыток и при активной блокировке', async () => {
    const { repo, service, ctx } = createAuthHarness();
    repo.findUserByUsername.mockResolvedValue(
      makeUser({ password_hash: correctHash }),
    );
    repo.getLoginSecurity.mockResolvedValueOnce(null);
    const lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
    repo.recordFailedLogin.mockResolvedValue({
      failed_attempts: 5,
      locked_until: lockedUntil,
    });

    await expect(
      service.login({ username: 'student', password: 'wrong-password' }, ctx),
    ).rejects.toMatchObject({
      code: 'ACCOUNT_LOCKED',
      status: 423,
      retryAfterSeconds: expect.any(Number),
    });
    expect(repo.recordFailedLogin).toHaveBeenCalledWith(USER_ID);

    repo.getLoginSecurity.mockResolvedValueOnce({
      failed_attempts: 5,
      locked_until: lockedUntil,
    });
    await expect(
      service.login({ username: 'student', password: 'correct-password' }, ctx),
    ).rejects.toMatchObject({ code: 'ACCOUNT_LOCKED', status: 423 });
  });

  it('при неверных учётных данных возвращает 401 INVALID_CREDENTIALS', async () => {
    const { repo, service, ctx } = createAuthHarness();
    repo.findUserByUsername.mockResolvedValue(
      makeUser({ password_hash: correctHash }),
    );
    repo.getLoginSecurity.mockResolvedValue(null);
    repo.recordFailedLogin.mockResolvedValue({
      failed_attempts: 1,
      locked_until: null,
    });

    await expect(
      service.login({ username: 'student', password: 'wrong-password' }, ctx),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS', status: 401 });
  });

  it('отклоняет недействительный refresh-токен и ротирует валидный', async () => {
    const { repo, service } = createAuthHarness();
    repo.rotateSession.mockResolvedValueOnce({ status: 'invalid' });
    await expect(service.refresh('old-token')).rejects.toMatchObject({
      code: 'REFRESH_TOKEN_INVALID',
      status: 401,
    });
    expect(repo.rotateSession).toHaveBeenCalledWith(
      sha256('old-token'),
      expect.any(String),
      expect.any(Date),
    );

    repo.rotateSession.mockResolvedValueOnce({
      status: 'rotated',
      user: makeUser({ password_hash: correctHash }),
      session: makeSession(),
    });
    const result = await service.refresh('old-token');
    expect(result.access_token).toBeTruthy();
    expect(result.refresh_token).not.toBe('old-token');
    expect(repo.rotateSession.mock.calls[1]?.[1]).toBe(sha256(result.refresh_token));
  });

  it('идемпотентно отзывает сессию по хешу refresh-токена', async () => {
    const { repo, service } = createAuthHarness();
    repo.revokeSessionByRefreshHash.mockResolvedValue(undefined);
    await service.logout('refresh-token');
    expect(repo.revokeSessionByRefreshHash).toHaveBeenCalledWith(
      sha256('refresh-token'),
    );
  });

  it('меняет пароль и отзывает остальные сессии, кроме текущей', async () => {
    const { repo, hasher, service } = createAuthHarness();
    const viewer: Viewer = { id: USER_ID, role: 'student', session_id: SESSION_ID };
    repo.findUserById.mockResolvedValue(
      makeUser({ password_hash: correctHash }),
    );

    await expect(
      service.changePassword(viewer, {
        current_password: 'wrong-password',
        new_password: 'new-password-123',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS', status: 401 });

    await expect(
      service.changePassword(viewer, {
        current_password: 'correct-password',
        new_password: 'short',
      }),
    ).rejects.toMatchObject({ code: 'WEAK_PASSWORD', status: 422 });

    await service.changePassword(viewer, {
      current_password: 'correct-password',
      new_password: 'new-password-123',
    });

    const [userId, newHash, keepSessionId] =
      repo.updatePasswordAndRevokeOtherSessions.mock.calls[0] ?? [];
    expect(userId).toBe(USER_ID);
    expect(keepSessionId).toBe(SESSION_ID);
    expect(await hasher.verify(newHash as string, 'new-password-123')).toBe(true);
  });
});

describe('JwtAuthGuard', () => {
  function createContext(
    request: AuthenticatedRequest,
  ) {
    return {
      getHandler: () => ({}),
      getClass: () => class {},
      switchToHttp: () => ({ getRequest: () => request }),
    } as never;
  }

  function createRequest(authorization?: string): AuthenticatedRequest {
    return {
      header: (name: string) =>
        name.toLowerCase() === 'authorization' ? authorization : undefined,
    } as AuthenticatedRequest;
  }

  function createGuard(isPublic: boolean) {
    const reflector = new Reflector();
    vi.spyOn(reflector, 'getAllAndOverride').mockReturnValue(isPublic);
    const jwt = new JwtService({ secret: JWT_SECRET });
    const repo = { findSessionViewer: vi.fn() };
    const guard = new JwtAuthGuard(reflector, jwt, repo as unknown as AuthRepository);
    return { guard, jwt, repo };
  }

  it('пропускает публичные маршруты без токена', async () => {
    const { guard } = createGuard(true);
    await expect(guard.canActivate(createContext(createRequest()))).resolves.toBe(true);
  });

  it('требует Bearer-токен и отклоняет отсутствующий токен', async () => {
    const { guard } = createGuard(false);
    await expect(
      guard.canActivate(createContext(createRequest())),
    ).rejects.toMatchObject({ code: 'TOKEN_INVALID', status: 401 });
  });

  it('проверяет активную сессию и блокировку пользователя', async () => {
    const { guard, jwt, repo } = createGuard(false);
    const token = await jwt.signAsync(
      { role: 'student', sid: SESSION_ID },
      { subject: USER_ID, expiresIn: 900 },
    );
    const request = createRequest(`Bearer ${token}`);

    repo.findSessionViewer.mockResolvedValueOnce({
      role: 'student',
      is_blocked: false,
      session_revoked_at: null,
      session_expires_at: new Date(Date.now() + 60_000),
    });
    await expect(guard.canActivate(createContext(request))).resolves.toBe(true);
    expect(request.viewer).toEqual({
      id: USER_ID,
      role: 'student',
      session_id: SESSION_ID,
    });

    repo.findSessionViewer.mockResolvedValueOnce({
      role: 'student',
      is_blocked: false,
      session_revoked_at: new Date(),
      session_expires_at: new Date(Date.now() + 60_000),
    });
    await expect(
      guard.canActivate(createContext(createRequest(`Bearer ${token}`))),
    ).rejects.toBeInstanceOf(AppException);

    repo.findSessionViewer.mockResolvedValueOnce({
      role: 'student',
      is_blocked: true,
      session_revoked_at: null,
      session_expires_at: new Date(Date.now() + 60_000),
    });
    await expect(
      guard.canActivate(createContext(createRequest(`Bearer ${token}`))),
    ).rejects.toMatchObject({ code: 'USER_BLOCKED', status: 403 });
  });
});
