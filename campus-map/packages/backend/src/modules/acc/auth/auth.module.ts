import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AUTH_POLICY } from '@campus-map/shared';
import { AppConfigModule } from '../../../config/app-config.module';
import { AppConfigService } from '../../../config/app-config.service';
import { RequestContextModule } from '../../../common/request-context/request-context.module';
import { AuthController } from './auth.controller';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { CAPTCHA_VERIFIER, PassThroughCaptchaVerifier } from './captcha-verifier';
import { JwtAuthGuard } from './jwt-auth.guard';
import { PasswordHasher } from './password-hasher.service';
import { UsersController } from './users.controller';
import { UsersRepository } from '../users.repository';
import { UsersService } from '../users.service';

@Module({
  imports: [
    AppConfigModule,
    RequestContextModule,
    JwtModule.registerAsync({
      imports: [AppConfigModule],
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        secret: config.jwtSecret,
        signOptions: { expiresIn: AUTH_POLICY.accessTokenTtlSeconds },
      }),
    }),
  ],
  controllers: [AuthController, UsersController],
  providers: [
    AuthRepository,
    AuthService,
    PasswordHasher,
    UsersRepository,
    UsersService,
    {
      provide: CAPTCHA_VERIFIER,
      useClass: PassThroughCaptchaVerifier,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
  exports: [AuthService, AuthRepository, PasswordHasher, UsersService, JwtModule],
})
export class AuthModule {}
