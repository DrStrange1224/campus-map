import { Module } from '@nestjs/common';
import { GeoModule } from '../../geodata/geo.module';
import { UploadsModule } from '../uploads/uploads.module';
import { MarkersController } from './markers.controller';
import { MarkersRepository } from './markers.repository';
import { MarkersService } from './markers.service';

@Module({
  imports: [GeoModule, UploadsModule],
  controllers: [MarkersController],
  providers: [MarkersRepository, MarkersService],
  exports: [MarkersService, MarkersRepository],
})
export class MarkersModule {}
