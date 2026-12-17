import { NestFactory } from '@nestjs/core';
import { type INestApplication, RequestMethod } from '@nestjs/common';
import { API_PREFIX } from '@campus-map/shared';
import { AppModule } from './app.module';
import { AppConfigService } from './config/app-config.service';

/**
 * Общая настройка приложения для main.ts и e2e-тестов.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(AppConfigService);

  app.setGlobalPrefix(API_PREFIX.replace(/^\/+/, ''), {
    exclude: [
      { path: 'health', method: RequestMethod.GET },
      { path: 'health/ready', method: RequestMethod.GET },
      { path: 'metrics', method: RequestMethod.GET },
    ],
  });

  const origins = config.corsOrigins;
  app.enableCors({
    origin: origins.length > 0 ? origins : false,
    credentials: false,
  });

  app.enableShutdownHooks();
}

export async function createApp(): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  return app;
}
