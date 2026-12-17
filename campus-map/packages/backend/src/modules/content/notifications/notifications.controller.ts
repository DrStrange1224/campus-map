import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { PAGINATION, type NotificationDto, type Page, type Viewer } from '@campus-map/shared';
import { CurrentViewer } from '../../../common/auth/current-viewer.decorator';
import { ZodValidationPipe } from '../../../common/http/zod-validation.pipe';
import { NotificationsService } from './notifications.service';

const booleanQuery = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => value === true || value === 'true' || value === '1');

const listQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(PAGINATION.minLimit)
    .max(PAGINATION.maxLimit)
    .default(PAGINATION.defaultLimit),
  cursor: z.string().min(1).max(512).optional(),
  unread_only: booleanQuery.optional(),
});

const idSchema = z.string().uuid();

@Controller('notifications')
export class NotificationsController {
  constructor(
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
  ) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(listQuerySchema))
    query: z.infer<typeof listQuerySchema>,
    @CurrentViewer() viewer: Viewer,
  ): Promise<Page<NotificationDto>> {
    return this.notifications.list(query, viewer);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  markAllRead(@CurrentViewer() viewer: Viewer): Promise<void> {
    return this.notifications.markAllRead(viewer);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  markRead(
    @Param('id', new ZodValidationPipe(idSchema)) id: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<void> {
    return this.notifications.markRead(id, viewer);
  }
}
