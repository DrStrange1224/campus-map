import { NestFactory } from '@nestjs/core';
import { type INestApplication, RequestMethod } from '@nestjs/common';
import {
  API_PREFIX,
  HEADERS,
  HEALTH_PATH,
  METRICS_PATH,
  READINESS_PATH,
} from '@campus-map/shared';
import { AppModule } from './app.module';
import { AppConfigService } from './config/app-config.service';

/**
 * Общая настройка приложения для main.ts и e2e-тестов.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(AppConfigService);

  app.setGlobalPrefix(API_PREFIX.replace(/^\/+/, ''), {
    exclude: [
      { path: HEALTH_PATH.replace(/^\/+/, ''), method: RequestMethod.GET },
      { path: READINESS_PATH.replace(/^\/+/, ''), method: RequestMethod.GET },
      { path: METRICS_PATH.replace(/^\/+/, ''), method: RequestMethod.GET },
    ],
  });

  const origins = config.corsOrigins;
  app.enableCors({
    origin: origins.includes('*') ? '*' : origins.length > 0 ? origins : false,
    credentials: false,
    exposedHeaders: [HEADERS.requestId, HEADERS.retryAfter],
  });

  app.enableShutdownHooks();
}

export async function createApp(): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  return app;
}
