import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import type {
  ModerationActionDto,
  Page,
  ReportDto,
  Viewer,
} from '@campus-map/shared';
import { CurrentViewer } from '../../common/auth/current-viewer.decorator';
import { ZodValidationPipe } from '../../common/http/zod-validation.pipe';
import { ModerationService } from './moderation.service';
import { ReportsService } from './reports.service';
import {
  applyModerationActionSchema,
  modIdParamSchema,
  moderationActionsQuerySchema,
  moderationQueueQuerySchema,
  type ApplyModerationActionBody,
  type ModerationQueueQuery,
} from './mod.schemas';
import type { z } from 'zod';

type ActionsQuery = z.infer<typeof moderationActionsQuerySchema>;

@Controller('moderation')
export class ModerationController {
  constructor(
    @Inject(ReportsService) private readonly reports: ReportsService,
    @Inject(ModerationService) private readonly moderation: ModerationService,
  ) {}

  @Get('queue')
  queue(
    @Query(new ZodValidationPipe(moderationQueueQuerySchema))
    query: ModerationQueueQuery,
    @CurrentViewer() viewer: Viewer,
  ): Promise<Page<ReportDto>> {
    return this.reports.queue(query, viewer);
  }

  @Get('reports/:id')
  report(
    @Param('id', new ZodValidationPipe(modIdParamSchema)) id: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<ReportDto> {
    return this.reports.getById(id, viewer);
  }

  @Get('actions')
  history(
    @Query(new ZodValidationPipe(moderationActionsQuerySchema))
    query: ActionsQuery,
    @CurrentViewer() viewer: Viewer,
  ): Promise<Page<ModerationActionDto>> {
    return this.moderation.history(query, viewer);
  }

  @Post('actions')
  apply(
    @Body(new ZodValidationPipe(applyModerationActionSchema))
    body: ApplyModerationActionBody,
    @CurrentViewer() viewer: Viewer,
  ): Promise<ModerationActionDto> {
    return this.moderation.apply(body, viewer);
  }
}
