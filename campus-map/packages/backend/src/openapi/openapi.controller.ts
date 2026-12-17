import { Controller, Get, Header, Inject } from '@nestjs/common';
import { Public } from '../common/auth/public.decorator';
import { buildOpenApiDocument } from './openapi.document';

@Public()
@Controller()
export class OpenApiController {
  @Get('openapi.json')
  @Header('Content-Type', 'application/json; charset=utf-8')
  document(): Record<string, unknown> {
    return buildOpenApiDocument();
  }
}
