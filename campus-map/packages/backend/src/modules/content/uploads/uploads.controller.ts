import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { createReadStream } from 'node:fs';
import type {
  PresignedUploadDto,
  Viewer,
} from '@campus-map/shared';
import { CurrentViewer } from '../../../common/auth/current-viewer.decorator';
import { Public } from '../../../common/auth/public.decorator';
import { AppException } from '../../../common/http/app-exception';
import { ZodValidationPipe } from '../../../common/http/zod-validation.pipe';
import { UploadsService } from './uploads.service';
import { presignUploadSchema, type PresignUploadBody } from './uploads.schemas';

function absoluteUrl(req: Request, url: string): string {
  if (/^[a-z]+:\/\//i.test(url)) return url;
  return `${req.protocol}://${req.get('host')}${url}`;
}

@Controller('uploads')
export class UploadsController {
  constructor(@Inject(UploadsService) private readonly uploads: UploadsService) {}

  @Post('presign')
  async presign(
    @CurrentViewer() viewer: Viewer,
    @Body(new ZodValidationPipe(presignUploadSchema)) body: PresignUploadBody,
    @Req() req: Request,
  ): Promise<PresignedUploadDto> {
    const dto = await this.uploads.presign(body, viewer);
    return { ...dto, upload_url: absoluteUrl(req, dto.upload_url) };
  }

  @Public()
  @Put('local/:token')
  async uploadLocal(
    @Param('token') token: string,
    @Req() req: Request,
  ): Promise<{ ok: true }> {
    const payload = this.uploads.verifyUploadToken(token);
    const contentType = (req.header('content-type') ?? '').split(';')[0]?.trim();
    if (contentType !== payload.ct) {
      throw AppException.validation([
        {
          field: 'content_type',
          code: 'MISMATCH',
          message: `Ожидается ${payload.ct}`,
        },
      ]);
    }
    const contentLength = Number(req.header('content-length'));
    if (Number.isFinite(contentLength) && contentLength > payload.max) {
      throw AppException.validation([
        {
          field: 'file',
          code: 'TOO_LARGE',
          message: `Файл превышает ${payload.max} байт`,
        },
      ]);
    }
    await this.uploads.saveLocalUpload(payload, req);
    return { ok: true };
  }

  @Public()
  @Get('files/:token')
  async download(
    @Param('token') token: string,
    @Res() res: Response,
  ): Promise<void> {
    const file = this.uploads.resolveFileToken(token);
    try {
      const stream = createReadStream(file.path);
      await new Promise<void>((resolve, reject) => {
        stream.once('open', () => resolve());
        stream.once('error', (error) => reject(error));
      });
      res.setHeader('Content-Type', file.contentType);
      res.setHeader('Cache-Control', 'private, max-age=3600');
      stream.pipe(res);
    } catch {
      throw new AppException('MARKER_NOT_FOUND', { detail: 'Файл не найден' });
    }
  }
}
