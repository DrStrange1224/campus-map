import { Controller, Get, Header, Inject, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../../common/auth/public.decorator';
import { DatabaseService } from '../../database/database.service';

@Public()
@Controller()
export class HealthController {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  @Get('health')
  health(): { status: 'ok'; service: string; timestamp: string } {
    return {
      status: 'ok',
      service: 'campus-map-backend',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('health/ready')
  async ready(
    @Res({ passthrough: true }) response: Response,
  ): Promise<{
    status: 'ok' | 'error';
    service: string;
    checks: { database: 'up' | 'down' };
    timestamp: string;
  }> {
    const databaseUp = await this.database.isHealthy();
    response.status(databaseUp ? 200 : 503);
    return {
      status: databaseUp ? 'ok' : 'error',
      service: 'campus-map-backend',
      checks: { database: databaseUp ? 'up' : 'down' },
      timestamp: new Date().toISOString(),
    };
  }

  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  metrics(): string {
    return [
      '# HELP campus_map_info Backend build info',
      '# TYPE campus_map_info gauge',
      'campus_map_info{service="campus-map-backend"} 1',
      '',
    ].join('\n');
  }
}
