import { Controller, HttpCode, HttpStatus, Inject, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { RealtimeTicketDto, Viewer } from '@campus-map/shared';
import { CurrentViewer } from '../../common/auth/current-viewer.decorator';
import { RealtimeGatewayService } from './realtime.gateway';

@Controller('realtime')
export class RealtimeController {
  constructor(
    @Inject(RealtimeGatewayService)
    private readonly gateway: RealtimeGatewayService,
  ) {}

  @Post('ticket')
  @HttpCode(HttpStatus.CREATED)
  issueTicket(
    @CurrentViewer() viewer: Viewer,
    @Req() req: Request,
  ): Promise<RealtimeTicketDto> {
    const forwarded = req.headers['x-forwarded-proto'];
    const forwardedProto =
      typeof forwarded === 'string'
        ? forwarded.split(',')[0]?.trim()
        : undefined;
    return this.gateway.issueTicket(viewer, {
      host: req.get('host'),
      forwardedProto: forwardedProto ?? req.protocol,
      secure: req.secure,
    });
  }
}
