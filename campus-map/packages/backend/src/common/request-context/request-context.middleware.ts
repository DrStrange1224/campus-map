import { Inject, Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { HEADERS, type RequestContext } from '@campus-map/shared';
import { RequestContextService } from './request-context.service';

const MAX_REQUEST_ID_LENGTH = 128;

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  constructor(
    @Inject(RequestContextService) private readonly requestContext: RequestContextService,
  ) {}

  use(req: Request, res: Response, next: NextFunction): void {
    const incoming = req.header(HEADERS.requestId)?.trim();
    const requestId =
      incoming && incoming.length > 0 && incoming.length <= MAX_REQUEST_ID_LENGTH
        ? incoming
        : `req_${randomUUID().replace(/-/g, '')}`;

    res.setHeader(HEADERS.requestId, requestId);

    const context: RequestContext = {
      request_id: requestId,
      ip: req.ip ?? req.socket.remoteAddress ?? '',
      user_agent: req.header('user-agent') ?? '',
    };

    this.requestContext.run(context, () => next());
  }
}
