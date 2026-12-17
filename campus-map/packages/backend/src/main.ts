import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { API_PREFIX } from '@campus-map/shared';
import { createApp } from './app.setup';
import { AppConfigService } from './config/app-config.service';

async function bootstrap(): Promise<void> {
  const app = await createApp();
  const config = app.get(AppConfigService);
  await app.listen(config.port);
  Logger.log(
    `Campus Map API is listening on http://localhost:${config.port}${API_PREFIX}`,
    'Bootstrap',
  );
}

bootstrap().catch((error: unknown) => {
  Logger.error(error, 'Bootstrap');
  process.exitCode = 1;
});
