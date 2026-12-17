import {
  Controller,
  Get,
  Inject,
  Param,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { BuildingDto, FloorDto, Page, PoiDto, RoomDto, SearchResultDto } from '@campus-map/shared';
import { withGeoCache } from '../../common/http/etag';
import { ZodValidationPipe } from '../../common/http/zod-validation.pipe';
import {
  idParamSchema,
  poisQuerySchema,
  searchQuerySchema,
  type PoisQuery,
  type SearchQuery,
} from './geo.schemas';
import { GeoService } from './geo.service';

@Controller()
export class GeoController {
  constructor(@Inject(GeoService) private readonly geo: GeoService) {}

  @Get('buildings')
  async buildings(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<BuildingDto[] | undefined> {
    return withGeoCache(req, res, await this.geo.buildings()) as BuildingDto[] | undefined;
  }

  @Get('buildings/:id')
  async building(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<BuildingDto | undefined> {
    return withGeoCache(req, res, await this.geo.building(id)) as BuildingDto | undefined;
  }

  @Get('buildings/:id/floors')
  async floors(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<FloorDto[] | undefined> {
    return withGeoCache(req, res, await this.geo.floors(id)) as FloorDto[] | undefined;
  }

  @Get('floors/:id/rooms')
  async rooms(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<RoomDto[] | undefined> {
    return withGeoCache(req, res, await this.geo.rooms(id)) as RoomDto[] | undefined;
  }

  @Get('pois')
  async pois(
    @Query(new ZodValidationPipe(poisQuerySchema)) query: PoisQuery,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Page<PoiDto> | undefined> {
    const body = await this.geo.pois(query);
    return withGeoCache(req, res, body) as Page<PoiDto> | undefined;
  }

  @Get('search')
  search(
    @Query(new ZodValidationPipe(searchQuerySchema)) query: SearchQuery,
  ): Promise<Page<SearchResultDto>> {
    return this.geo.search(query.q, query.limit);
  }
}
