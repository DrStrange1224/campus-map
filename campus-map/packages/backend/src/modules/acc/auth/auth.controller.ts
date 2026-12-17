import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
} from '@nestjs/common';
import type {
  AuthResult,
  LoginRequest,
  LogoutRequest,
  RefreshTokenRequest,
  RegisterRequest,
  RequestContext,
} from '@campus-map/shared';
import { Public } from '../../../common/auth/public.decorator';
import { ZodValidationPipe } from '../../../common/http/zod-validation.pipe';
import { RequestContextService } from '../../../common/request-context/request-context.service';
import { AuthService } from './auth.service';
import {
  loginRequestSchema,
  logoutRequestSchema,
  refreshTokenRequestSchema,
  registerRequestSchema,
} from './auth.schemas';

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(RequestContextService) private readonly requestContext: RequestContextService,
  ) {}

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  register(
    @Body(new ZodValidationPipe(registerRequestSchema)) body: RegisterRequest,
  ): Promise<AuthResult> {
    return this.auth.register(body, this.context());
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body(new ZodValidationPipe(loginRequestSchema)) body: LoginRequest): Promise<AuthResult> {
    return this.auth.login(body, this.context());
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(
    @Body(new ZodValidationPipe(refreshTokenRequestSchema)) body: RefreshTokenRequest,
  ): Promise<AuthResult> {
    return this.auth.refresh(body.refresh_token);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(
    @Body(new ZodValidationPipe(logoutRequestSchema)) body: LogoutRequest,
  ): Promise<void> {
    return this.auth.logout(body.refresh_token);
  }

  private context(): RequestContext {
    return (
      this.requestContext.current ?? {
        request_id: this.requestContext.requestId,
        ip: '',
        user_agent: '',
      }
    );
  }
}
