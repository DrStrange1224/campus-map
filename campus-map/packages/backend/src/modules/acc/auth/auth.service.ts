import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  AUTH_POLICY,
  getPasswordIssues,
  isValidUsername,
  normalizeUsername,
  type AuthResult,
  type AuthService as AuthServiceContract,
  type ChangePasswordRequest,
  type LoginRequest,
  type RegisterRequest,
  type RequestContext,
  type Viewer,
  type MeDto,
} from '@campus-map/shared';
import { AppException } from '../../../common/http/app-exception';
import { toMeDto } from '../user.mapper';
import { AuthRepository, type UserRecord } from './auth.repository';
import { CAPTCHA_VERIFIER, type CaptchaVerifier } from './captcha-verifier';
import { PasswordHasher } from './password-hasher.service';

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '23505'
  );
}

function secondsUntil(date: Date | string): number {
  const time = (date instanceof Date ? date : new Date(date)).getTime();
  return Math.max(1, Math.ceil((time - Date.now()) / 1000));
}

@Injectable()
export class AuthService implements AuthServiceContract {
  constructor(
    @Inject(AuthRepository) private readonly repo: AuthRepository,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(CAPTCHA_VERIFIER) private readonly captcha: CaptchaVerifier,
  ) {}

  async register(input: RegisterRequest, _ctx: RequestContext): Promise<AuthResult> {
    const username = normalizeUsername(input.username);
    if (!isValidUsername(username)) {
      throw AppException.validation([
        {
          field: 'username',
          code: 'INVALID_FORMAT',
          message: 'username: 3–32 символа, только [a-z0-9._-]',
        },
      ]);
    }

    const passwordIssues = getPasswordIssues(input.password, username);
    if (passwordIssues.length > 0) {
      throw new AppException('WEAK_PASSWORD', {
        detail: 'Пароль должен быть от 8 до 72 символов и не совпадать с username',
      });
    }

    const displayName = (input.display_name ?? username).trim();
    if (displayName.length < 1 || displayName.length > 50) {
      throw AppException.validation([
        {
          field: 'display_name',
          code: 'INVALID_LENGTH',
          message: 'display_name: от 1 до 50 символов',
        },
      ]);
    }

    const passwordHash = await this.hasher.hash(input.password);
    const refresh = this.createRefreshToken();

    try {
      const { user, session } = await this.repo.createUserWithSession({
        username,
        password_hash: passwordHash,
        display_name: displayName,
        refresh_token_hash: refresh.hash,
        expires_at: refresh.expiresAt,
      });
      return this.buildAuthResult(user, session.id, refresh.token);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppException('USERNAME_TAKEN', {
          detail: `Username «${username}» уже занят`,
        });
      }
      throw error;
    }
  }

  async login(input: LoginRequest, ctx: RequestContext): Promise<AuthResult> {
    const ipAttempts = await this.repo.consumeIpLoginAttempt(ctx.ip || 'unknown');
    if (ipAttempts.attempts >= AUTH_POLICY.ipLoginAttemptsPerMinuteBeforeCaptcha) {
      const windowEndsAt = new Date(ipAttempts.window_started_at).getTime() + 60_000;
      const retryAfterSeconds = Math.max(1, Math.ceil((windowEndsAt - Date.now()) / 1000));
      const captchaToken = input.captcha_token?.trim();
      if (!captchaToken) {
        throw new AppException('CAPTCHA_REQUIRED', {
          detail: 'Слишком много попыток входа с одного IP, требуется капча',
          retryAfterSeconds,
        });
      }
      const captchaValid = await this.captcha.verify(captchaToken, ctx);
      if (!captchaValid) {
        throw new AppException('CAPTCHA_REQUIRED', {
          detail: 'Капча не прошла проверку',
          retryAfterSeconds,
        });
      }
    }

    const username = normalizeUsername(input.username);
    const user = await this.repo.findUserByUsername(username);
    if (!user) {
      throw new AppException('INVALID_CREDENTIALS', {
        detail: 'Неверный username или пароль',
      });
    }

    const security = await this.repo.getLoginSecurity(user.id);
    if (security?.locked_until && new Date(security.locked_until).getTime() > Date.now()) {
      throw new AppException('ACCOUNT_LOCKED', {
        detail: 'Учётная запись временно заблокирована из-за неверных попыток входа',
        retryAfterSeconds: secondsUntil(security.locked_until),
      });
    }

    const passwordValid = await this.hasher.verify(user.password_hash, input.password);
    if (!passwordValid) {
      const failed = await this.repo.recordFailedLogin(user.id);
      if (failed.locked_until) {
        throw new AppException('ACCOUNT_LOCKED', {
          detail: `Учётная запись заблокирована на ${AUTH_POLICY.lockDurationMinutes} минут`,
          retryAfterSeconds: secondsUntil(failed.locked_until),
        });
      }
      throw new AppException('INVALID_CREDENTIALS', {
        detail: 'Неверный username или пароль',
      });
    }

    if (user.is_blocked) {
      throw new AppException('USER_BLOCKED', {
        detail: 'Пользователь заблокирован',
      });
    }

    await this.repo.resetLoginSecurity(user.id);
    await this.repo.touchLastSeen(user.id);
    const refresh = this.createRefreshToken();
    const session = await this.repo.createSession(user.id, refresh.hash, refresh.expiresAt);
    return this.buildAuthResult(user, session.id, refresh.token);
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    const nextRefresh = this.createRefreshToken();
    const result = await this.repo.rotateSession(
      sha256(refreshToken),
      nextRefresh.hash,
      nextRefresh.expiresAt,
    );

    if (result.status === 'blocked') {
      throw new AppException('USER_BLOCKED', { detail: 'Пользователь заблокирован' });
    }
    if (result.status !== 'rotated') {
      throw new AppException('REFRESH_TOKEN_INVALID', {
        detail: 'Refresh-токен недействителен или уже использован',
      });
    }

    return this.buildAuthResult(result.user, result.session.id, nextRefresh.token);
  }

  async logout(refreshToken: string): Promise<void> {
    await this.repo.revokeSessionByRefreshHash(sha256(refreshToken));
  }

  async changePassword(viewer: Viewer, input: ChangePasswordRequest): Promise<void> {
    const user = await this.repo.findUserById(viewer.id);
    if (!user) {
      throw new AppException('TOKEN_INVALID', { detail: 'Пользователь не найден' });
    }

    const currentValid = await this.hasher.verify(user.password_hash, input.current_password);
    if (!currentValid) {
      throw new AppException('INVALID_CREDENTIALS', {
        detail: 'Неверный текущий пароль',
      });
    }

    const passwordIssues = getPasswordIssues(input.new_password, user.username);
    if (passwordIssues.length > 0) {
      throw new AppException('WEAK_PASSWORD', {
        detail: 'Пароль должен быть от 8 до 72 символов и не совпадать с username',
      });
    }

    const passwordHash = await this.hasher.hash(input.new_password);
    await this.repo.updatePasswordAndRevokeOtherSessions(
      user.id,
      passwordHash,
      viewer.session_id,
    );
  }

  private createRefreshToken(): { token: string; hash: string; expiresAt: Date } {
    const token = randomBytes(48).toString('base64url');
    return {
      token,
      hash: sha256(token),
      expiresAt: new Date(Date.now() + AUTH_POLICY.refreshTokenTtlDays * 24 * 60 * 60 * 1000),
    };
  }

  private async buildAuthResult(
    user: UserRecord,
    sessionId: string,
    refreshToken: string,
  ): Promise<AuthResult> {
    const accessToken = await this.jwt.signAsync(
      { role: user.role, sid: sessionId },
      {
        subject: user.id,
        expiresIn: AUTH_POLICY.accessTokenTtlSeconds,
      },
    );
    return {
      user: this.mapUser(user),
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 900,
      refresh_token: refreshToken,
    };
  }

  private mapUser(user: UserRecord): MeDto {
    return toMeDto(user);
  }
}
