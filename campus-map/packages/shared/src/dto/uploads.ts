import type { Timestamp } from '../base';
import type { UploadPurpose } from '../enums';

/** Тело POST /uploads/presign. */
export interface PresignUploadRequest {
  purpose: UploadPurpose;
  content_type: string;
  size_bytes: number;
}

/** Ответ POST /uploads/presign. */
export interface PresignedUploadDto {
  upload_url: string;
  method: 'PUT';
  storage_key: string;
  expires_at: Timestamp;
  max_size_bytes: number;
}
