import { z } from 'zod';
import { UPLOAD_PURPOSES } from '@campus-map/shared';

export const presignUploadSchema = z.object({
  purpose: z.enum(UPLOAD_PURPOSES),
  content_type: z.string().min(1).max(128),
  size_bytes: z.number().int().positive(),
});

export type PresignUploadBody = z.infer<typeof presignUploadSchema>;
