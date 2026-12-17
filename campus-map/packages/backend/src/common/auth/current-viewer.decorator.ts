import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { Viewer } from '@campus-map/shared';

export interface AuthenticatedRequest extends Request {
  viewer?: Viewer;
}

/** Достаёт Viewer, установленный JwtAuthGuard. */
export const CurrentViewer = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Viewer => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.viewer) {
      throw new Error('CurrentViewer used on a route without JwtAuthGuard');
    }
    return request.viewer;
  },
);
