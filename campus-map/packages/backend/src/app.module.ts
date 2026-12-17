import { Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AppConfigModule } from './config/app-config.module';
import { ProblemDetailsFilter } from './common/http/problem-details.filter';
import { RequestContextMiddleware } from './common/request-context/request-context.middleware';
import { RequestContextModule } from './common/request-context/request-context.module';
import { RateLimitModule } from './common/rate-limit/rate-limit.module';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './modules/acc/auth/auth.module';
import { UploadsModule } from './modules/content/uploads/uploads.module';
import { MarkersModule } from './modules/content/markers/markers.module';
import { CommentsModule } from './modules/content/comments/comments.module';
import { NotificationsModule } from './modules/content/notifications/notifications.module';
import { ModModule } from './modules/mod/mod.module';
import { GeoModule } from './modules/geodata/geo.module';
import { HealthModule } from './modules/health/health.module';
import { OpenApiModule } from './openapi/openapi.module';
import { RealtimeModule } from './modules/rt/realtime.module';

@Module({
  imports: [
    AppConfigModule,
    DatabaseModule,
    RequestContextModule,
    RateLimitModule,
    RealtimeModule,
    AuthModule,
    UploadsModule,
    MarkersModule,
    NotificationsModule,
    CommentsModule,
    ModModule,
    GeoModule,
    HealthModule,
    OpenApiModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: ProblemDetailsFilter,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('{*path}');
  }
}
