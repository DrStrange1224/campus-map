import { Global, Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { RealtimeService } from './realtime.service';

@Global()
@Module({
  imports: [DatabaseModule],
  providers: [RealtimeService],
  exports: [RealtimeService],
})
export class RealtimeModule {}
