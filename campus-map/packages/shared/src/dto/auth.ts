import type { Uuid } from '../base';
import type { Role } from '../enums';
import type { MeDto } from './users';

/** Общий ответ успешной регистрации, входа и refresh. */
export interface AuthResult {
  user: MeDto;
  /** JWT, 15 минут. */
  access_token: string;
  token_type: 'Bearer';
  expires_in: 900;
  /** Непрозрачная строка, 30 дней, ротация при каждом refresh. */
  refresh_token: string;
}

/** Payload access-токена (JWT). */
export interface AccessTokenPayload {
  sub: Uuid;
  role: Role;
  sid: Uuid;
  iat: number;
  exp: number;
}

export interface RegisterRequest {
  username: string;
  password: string;
  display_name?: string;
}

export interface LoginRequest {
  username: string;
  password: string;
  captcha_token?: string;
}

export interface RefreshTokenRequest {
  refresh_token: string;
}

export interface LogoutRequest {
  refresh_token: string;
}

export interface ChangePasswordRequest {
  current_password: string;
  new_password: string;
}
