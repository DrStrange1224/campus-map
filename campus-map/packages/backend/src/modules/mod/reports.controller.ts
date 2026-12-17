import { Body, Controller, Inject, Post } from '@nestjs/common';
import type { ReportDto, Viewer } from '@campus-map/shared';
import { CurrentViewer } from '../../common/auth/current-viewer.decorator';
import { ZodValidationPipe } from '../../common/http/zod-validation.pipe';
import { ReportsService } from './reports.service';
import { createReportSchema, type CreateReportBody } from './mod.schemas';

@Controller('reports')
export class ReportsController {
  constructor(@Inject(ReportsService) private readonly reports: ReportsService) {}

  @Post()
  create(
    @CurrentViewer() viewer: Viewer,
    @Body(new ZodValidationPipe(createReportSchema)) body: CreateReportBody,
  ): Promise<ReportDto> {
    return this.reports.create(body, viewer);
  }
}
