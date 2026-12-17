import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { API_PREFIX, ROUTES, type MarkerDto, type Viewer } from '@campus-map/shared';
import { CurrentViewer } from '../../../common/auth/current-viewer.decorator';
import { ZodValidationPipe } from '../../../common/http/zod-validation.pipe';
import { MarkersService } from './markers.service';
import {
  createMarkerSchema,
  listMarkersQuerySchema,
  toListMarkersQuery,
  updateMarkerSchema,
  type ListMarkersRawQuery,
} from './markers.schemas';
import { z } from 'zod';
import type { CreateMarkerCommand, UpdateMarkerCommand } from '@campus-map/shared';

const idParamSchema = z.string().uuid();
const idempotencyKeySchema = z.string().min(1).max(200);

@Controller('markers')
export class MarkersController {
  constructor(@Inject(MarkersService) private readonly markers: MarkersService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(listMarkersQuerySchema)) raw: ListMarkersRawQuery,
    @CurrentViewer() viewer: Viewer,
  ): Promise<{ items: MarkerDto[]; next_cursor: string | null }> {
    return this.markers.list(toListMarkersQuery(raw), viewer);
  }

  @Post()
  async create(
    @CurrentViewer() viewer: Viewer,
    @Body(new ZodValidationPipe(createMarkerSchema)) body: CreateMarkerCommand,
    @Headers('idempotency-key') rawKey: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MarkerDto> {
    const key = rawKey
      ? new ZodValidationPipe(idempotencyKeySchema).transform(rawKey)
      : undefined;
    const dto = await this.markers.create(body, viewer, key);
    res.setHeader('Location', `${API_PREFIX}${ROUTES.markers.byId(dto.id)}`);
    return dto;
  }

  @Get(':id')
  get(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<MarkerDto> {
    return this.markers.get(id, viewer);
  }

  @Patch(':id')
  update(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentViewer() viewer: Viewer,
    @Body(new ZodValidationPipe(updateMarkerSchema))
    body: UpdateMarkerCommand & { type?: string },
  ): Promise<MarkerDto> {
    return this.markers.update(id, body, viewer);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<void> {
    return this.markers.remove(id, viewer);
  }

  @Post(':id/likes')
  @HttpCode(HttpStatus.OK)
  like(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<{ likes_count: number; liked_by_me: boolean }> {
    return this.markers.like(id, viewer);
  }

  @Delete(':id/likes')
  unlike(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<{ likes_count: number; liked_by_me: boolean }> {
    return this.markers.unlike(id, viewer);
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  resolve(
    @Param('id', new ZodValidationPipe(idParamSchema)) id: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<MarkerDto> {
    return this.markers.resolve(id, viewer);
  }
}
