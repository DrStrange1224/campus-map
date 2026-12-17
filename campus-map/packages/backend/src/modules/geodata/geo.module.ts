import { Module } from '@nestjs/common';
import { GeoController } from './geo.controller';
import { GeoLookupService } from './geo-lookup.service';
import { GeoRepository } from './geo.repository';
import { GeoService } from './geo.service';

@Module({
  controllers: [GeoController],
  providers: [GeoRepository, GeoService, GeoLookupService],
  exports: [GeoService, GeoLookupService],
})
export class GeoModule {}
