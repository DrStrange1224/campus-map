import { Controller, Get, Header } from '@nestjs/common';

@Controller()
export class HealthController {
  @Get('health')
  health(): { status: 'ok'; service: string; timestamp: string } {
    return {
      status: 'ok',
      service: 'campus-map-backend',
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
