import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { API_PREFIX } from '@campus-map/shared';
import { createApp } from './app.setup';
import { AppConfigService } from './config/app-config.service';

async function bootstrap(): Promise<void> {
  const app = await createApp();
  const config = app.get(AppConfigService);
  await app.listen(config.port, config.host);
  Logger.log(
    `Campus Map API is listening on http://${config.host}:${config.port}${API_PREFIX} (LAN/local PoC, no TLS)`,
    'Bootstrap',
  );
}

bootstrap().catch((error: unknown) => {
  Logger.error(error, 'Bootstrap');
  process.exitCode = 1;
});
