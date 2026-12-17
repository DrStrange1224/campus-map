import {
  Inject,
  Injectable,
  type OnModuleInit,
  Logger,
} from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import {
  API_PREFIX,
  CACHE_POLICY,
  MARKER_LIMITS,
  UPLOAD_PURPOSES,
  UPLOAD_RULES,
  type PresignUploadRequest,
  type PresignedUploadDto,
  type UploadPurpose,
  type UploadsService as UploadsServiceContract,
  type Viewer,
} from '@campus-map/shared';
import { AppConfigService } from '../../../config/app-config.service';
import { AppException } from '../../../common/http/app-exception';

type UploadTokenPayload = {
  typ: 'up';
  key: string;
  ct: string;
  max: number;
  exp: number;
};

type FileTokenPayload = {
  typ: 'dl';
  key: string;
  exp: number;
};

const CONTENT_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'application/pdf': 'pdf',
};

const EXTENSION_CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
};

const UPLOAD_TOKEN_TTL_SECONDS = 15 * 60;

@Injectable()
export class UploadsService implements UploadsServiceContract, OnModuleInit {
  private readonly logger = new Logger(UploadsService.name);
  private readonly baseDir: string;

  constructor(@Inject(AppConfigService) private readonly config: AppConfigService) {
    this.baseDir = path.resolve(process.cwd(), config.uploadDir);
  }

  async onModuleInit(): Promise<void> {
    await mkdir(this.baseDir, { recursive: true }).catch((error: unknown) => {
      this.logger.warn(`Cannot create upload dir ${this.baseDir}: ${String(error)}`);
    });
  }

  async presign(input: PresignUploadRequest, viewer: Viewer): Promise<PresignedUploadDto> {
    if (!UPLOAD_PURPOSES.includes(input.purpose)) {
      throw AppException.validation([
        { field: 'purpose', code: 'INVALID_ENUM', message: 'Неизвестное назначение загрузки' },
      ]);
    }
    if (input.purpose === 'floor_plan' && viewer.role !== 'admin') {
      throw new AppException('FORBIDDEN_ROLE', {
        detail: 'Загрузка планов этажей доступна только администратору',
      });
    }

    const rule = UPLOAD_RULES[input.purpose as UploadPurpose];
    if (!rule.contentTypes.includes(input.content_type)) {
      throw AppException.validation([
        {
          field: 'content_type',
          code: 'UNSUPPORTED_CONTENT_TYPE',
          message: `Допустимо: ${rule.contentTypes.join(', ')}`,
        },
      ]);
    }
    if (input.size_bytes > rule.maxBytes) {
      throw AppException.validation([
        {
          field: 'size_bytes',
          code: 'TOO_LARGE',
          message: `Максимум ${rule.maxBytes} байт`,
        },
      ]);
    }

    const now = new Date();
    const ext = CONTENT_EXTENSIONS[input.content_type] ?? 'bin';
    const storageKey = `${input.purpose}/${now.getUTCFullYear()}/${String(
      now.getUTCMonth() + 1,
    ).padStart(2, '0')}/${randomUUID()}.${ext}`;
    const expiresAt = new Date(now.getTime() + UPLOAD_TOKEN_TTL_SECONDS * 1000);
    const token = this.signToken({
      typ: 'up',
      key: storageKey,
      ct: input.content_type,
      max: rule.maxBytes,
      exp: Math.floor(expiresAt.getTime() / 1000),
    });

    return {
      upload_url: `${API_PREFIX}/uploads/local/${token}`,
      method: 'PUT',
      storage_key: storageKey,
      expires_at: expiresAt.toISOString(),
      max_size_bytes: rule.maxBytes,
    };
  }

  verifyUploadToken(token: string): UploadTokenPayload {
    const payload = this.verifyToken<UploadTokenPayload>(token, 'up');
    if (typeof payload.key !== 'string' || typeof payload.ct !== 'string') {
      throw AppException.validation([
        { field: 'upload_url', code: 'INVALID_TOKEN', message: 'Повреждённая ссылка загрузки' },
      ]);
    }
    return payload;
  }

  async saveLocalUpload(payload: UploadTokenPayload, stream: Readable): Promise<number> {
    const filePath = this.resolveKey(payload.key);
    await mkdir(path.dirname(filePath), { recursive: true });
    const tempPath = `${filePath}.tmp-${randomUUID()}`;
    let size = 0;
    const chunks: Buffer[] = [];

    try {
      for await (const chunk of stream) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
        size += buffer.length;
        if (size > payload.max) {
          throw AppException.validation([
            {
              field: 'file',
              code: 'TOO_LARGE',
              message: `Файл превышает ${payload.max} байт`,
            },
          ]);
        }
        chunks.push(buffer);
      }
      if (size === 0) {
        throw AppException.validation([
          { field: 'file', code: 'EMPTY', message: 'Пустой файл' },
        ]);
      }
      await writeFile(tempPath, Buffer.concat(chunks));
      await rename(tempPath, filePath);
      return size;
    } catch (error) {
      await rm(tempPath, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async verifyMarkerPhotoKey(storageKey: string): Promise<void> {
    const validKey = /^marker_photo\/\d{4}\/\d{2}\/[0-9a-f-]+\.(jpg|png|webp)$/.test(
      storageKey,
    );
    if (!validKey) {
      throw photoNotUploaded();
    }
    try {
      const info = await stat(this.resolveKey(storageKey));
      if (!info.isFile() || info.size <= 0 || info.size > MARKER_LIMITS.photoMaxBytes) {
        throw photoNotUploaded();
      }
    } catch {
      throw photoNotUploaded();
    }
  }

  photoUrl(storageKey: string): string {
    const expiresAt = Math.floor(
      (Date.now() + CACHE_POLICY.markerPhotoUrlTtlSeconds * 1000) / 1000,
    );
    const token = this.signToken({ typ: 'dl', key: storageKey, exp: expiresAt });
    const relative = `${API_PREFIX}/uploads/files/${token}`;
    return `${this.config.uploadPublicUrl}${relative}`;
  }

  resolveFileToken(token: string): { path: string; contentType: string } {
    const payload = this.verifyToken<FileTokenPayload>(token, 'dl');
    const ext = path.extname(payload.key).slice(1).toLowerCase();
    const contentType = EXTENSION_CONTENT_TYPES[ext];
    if (!contentType) {
      throw new AppException('MARKER_NOT_FOUND', { detail: 'Файл не найден' });
    }
    return { path: this.resolveKey(payload.key), contentType };
  }

  createFileStream(filePath: string): Readable {
    return createReadStream(filePath);
  }

  private resolveKey(key: string): string {
    const resolved = path.resolve(this.baseDir, key);
    if (resolved !== this.baseDir && !resolved.startsWith(`${this.baseDir}${path.sep}`)) {
      throw AppException.validation([
        { field: 'storage_key', code: 'INVALID_PATH', message: 'Некорректный путь' },
      ]);
    }
    return resolved;
  }

  private signToken(payload: UploadTokenPayload | FileTokenPayload): string {
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const signature = createHmac('sha256', `${this.config.jwtSecret}:uploads`)
      .update(body)
      .digest('base64url');
    return `${body}.${signature}`;
  }

  private verifyToken<T extends { typ: string; exp: number }>(
    token: string,
    expectedType: T['typ'],
  ): T {
    const [body, signature] = token.split('.');
    if (!body || !signature) {
      throw AppException.validation([
        { field: 'upload_url', code: 'INVALID_TOKEN', message: 'Некорректная подпись ссылки' },
      ]);
    }
    const expected = createHmac('sha256', `${this.config.jwtSecret}:uploads`)
      .update(body)
      .digest('base64url');
    const providedBuf = Buffer.from(signature);
    const expectedBuf = Buffer.from(expected);
    if (
      providedBuf.length !== expectedBuf.length ||
      !timingSafeEqual(providedBuf, expectedBuf)
    ) {
      throw AppException.validation([
        { field: 'upload_url', code: 'INVALID_TOKEN', message: 'Некорректная подпись ссылки' },
      ]);
    }
    let payload: T;
    try {
      payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T;
    } catch {
      throw AppException.validation([
        { field: 'upload_url', code: 'INVALID_TOKEN', message: 'Повреждённая ссылка' },
      ]);
    }
    if (payload.typ !== expectedType || typeof payload.exp !== 'number') {
      throw AppException.validation([
        { field: 'upload_url', code: 'INVALID_TOKEN', message: 'Неверный тип ссылки' },
      ]);
    }
    if (payload.exp <= Math.floor(Date.now() / 1000)) {
      throw AppException.validation([
        { field: 'upload_url', code: 'TOKEN_EXPIRED', message: 'Ссылка истекла' },
      ]);
    }
    return payload;
  }
}

export function photoNotUploaded(): AppException {
  return new AppException('PHOTO_NOT_UPLOADED', {
    detail: 'Фото не загружено или превышает допустимый размер',
  });
}

export type { UploadTokenPayload, FileTokenPayload };
