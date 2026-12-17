import { Module } from '@nestjs/common';
import { CommentsModule } from '../content/comments/comments.module';
import { MarkersModule } from '../content/markers/markers.module';
import { ModerationController } from './moderation.controller';
import { ModerationRepository } from './moderation.repository';
import { ModerationService } from './moderation.service';
import { ReportsController } from './reports.controller';
import { ReportsRepository } from './reports.repository';
import { ReportsService } from './reports.service';

@Module({
  imports: [MarkersModule, CommentsModule],
  controllers: [ReportsController, ModerationController],
  providers: [
    ReportsRepository,
    ModerationRepository,
    ReportsService,
    ModerationService,
  ],
  exports: [ReportsService, ModerationService],
})
export class ModModule {}
