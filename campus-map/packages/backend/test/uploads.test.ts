import 'reflect-metadata';
import { Readable } from 'node:stream';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Viewer } from '@campus-map/shared';
import type { AppConfigService } from '../src/config/app-config.service';
import { UploadsService } from '../src/modules/content/uploads/uploads.service';

const student: Viewer = {
  id: '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e70',
  role: 'student',
  session_id: '0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e71',
};

describe('UploadsService', () => {
  let dir: string;
  let service: UploadsService;

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'campus-map-uploads-'));
    const config = {
      uploadDir: dir,
      uploadPublicUrl: '',
      jwtSecret: 'test-secret-0123456789-0123456789-0123456789',
    } as unknown as AppConfigService;
    service = new UploadsService(config);
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('выдаёт presigned PUT для допустимого фото метки', async () => {
    const dto = await service.presign(
      { purpose: 'marker_photo', content_type: 'image/jpeg', size_bytes: 1024 },
      student,
    );
    expect(dto.method).toBe('PUT');
    expect(dto.storage_key).toMatch(/^marker_photo\/\d{4}\/\d{2}\/.+\.jpg$/);
    expect(dto.max_size_bytes).toBe(5 * 1024 * 1024);
    expect(dto.upload_url).toMatch(/^\/api\/v1\/uploads\/local\//);

    const token = dto.upload_url.split('/').pop()!;
    const payload = service.verifyUploadToken(token);
    expect(payload.key).toBe(dto.storage_key);
    expect(payload.ct).toBe('image/jpeg');
  });

  it('проверяет тип, размер и роль для планов этажей', async () => {
    await expect(
      service.presign(
        { purpose: 'marker_photo', content_type: 'image/gif', size_bytes: 100 },
        student,
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 422 });

    await expect(
      service.presign(
        { purpose: 'avatar', content_type: 'image/png', size_bytes: 3 * 1024 * 1024 },
        student,
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', status: 422 });

    await expect(
      service.presign(
        { purpose: 'floor_plan', content_type: 'application/pdf', size_bytes: 100 },
        student,
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN_ROLE', status: 403 });

    const admin = { ...student, role: 'admin' as const };
    const plan = await service.presign(
      { purpose: 'floor_plan', content_type: 'application/pdf', size_bytes: 100 },
      admin,
    );
    expect(plan.storage_key).toMatch(/\.pdf$/);
  });

  it('сохраняет файл, проверяет ключ фото и отдаёт подписанную ссылку', async () => {
    const dto = await service.presign(
      { purpose: 'marker_photo', content_type: 'image/png', size_bytes: 4 },
      student,
    );
    const token = dto.upload_url.split('/').pop()!;
    const payload = service.verifyUploadToken(token);

    await service.saveLocalUpload(payload, Readable.from([Buffer.from([1, 2, 3, 4])]));
    await expect(service.verifyMarkerPhotoKey(dto.storage_key)).resolves.toBeUndefined();

    const photoUrl = service.photoUrl(dto.storage_key);
    expect(photoUrl).toMatch(/^\/api\/v1\/uploads\/files\//);
    const file = service.resolveFileToken(photoUrl.split('/').pop()!);
    expect(file.contentType).toBe('image/png');
  });

  it('отклоняет не загруженный или повреждённый ключ', async () => {
    await expect(
      service.verifyMarkerPhotoKey('marker_photo/2026/12/missing.jpg'),
    ).rejects.toMatchObject({ code: 'PHOTO_NOT_UPLOADED', status: 422 });

    await expect(
      service.verifyMarkerPhotoKey('../etc/passwd'),
    ).rejects.toMatchObject({ code: 'PHOTO_NOT_UPLOADED', status: 422 });

    expect(() => service.verifyUploadToken('broken.token')).toThrow();
  });
});
