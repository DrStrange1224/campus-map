import { Global, Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { RealtimeController } from './realtime.controller';
import { RealtimeGatewayService } from './realtime.gateway';
import { RealtimeService } from './realtime.service';
import { RealtimeTicketsRepository } from './realtime-tickets.repository';

@Global()
@Module({
  imports: [DatabaseModule],
  controllers: [RealtimeController],
  providers: [
    RealtimeService,
    RealtimeTicketsRepository,
    RealtimeGatewayService,
  ],
  exports: [
    RealtimeService,
    RealtimeTicketsRepository,
    RealtimeGatewayService,
  ],
})
export class RealtimeModule {}
