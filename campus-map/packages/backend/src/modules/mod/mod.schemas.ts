import { z } from 'zod';
import {
  MODERATION_ACTIONS,
  MODERATION_TARGET_TYPES,
  PAGINATION,
  REPORT_REASONS,
  REPORT_STATUSES,
} from '@campus-map/shared';

export const modIdParamSchema = z.string().uuid();

export const createReportSchema = z
  .object({
    marker_id: z.string().uuid().optional(),
    comment_id: z.string().uuid().optional(),
    reason: z.enum(REPORT_REASONS),
  })
  .superRefine((value, ctx) => {
    const count =
      (value.marker_id !== undefined ? 1 : 0) +
      (value.comment_id !== undefined ? 1 : 0);
    if (count !== 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['marker_id'],
        message: 'Укажите ровно одно из marker_id или comment_id',
      });
    }
  });

export const applyModerationActionSchema = z.object({
  report_id: z.string().uuid().optional(),
  target_type: z.enum(MODERATION_TARGET_TYPES),
  target_id: z.string().uuid(),
  action: z.enum(MODERATION_ACTIONS),
  reason: z.string().min(1).max(1000),
});

export const moderationQueueQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(PAGINATION.minLimit)
    .max(PAGINATION.maxLimit)
    .default(PAGINATION.defaultLimit),
  cursor: z.string().min(1).max(1024).optional(),
  status: z.enum(REPORT_STATUSES).optional(),
});

export const moderationActionsQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(PAGINATION.minLimit)
    .max(PAGINATION.maxLimit)
    .default(PAGINATION.defaultLimit),
  cursor: z.string().min(1).max(1024).optional(),
});

export type CreateReportBody = z.infer<typeof createReportSchema>;
export type ApplyModerationActionBody = z.infer<typeof applyModerationActionSchema>;
export type ModerationQueueQuery = z.infer<typeof moderationQueueQuerySchema>;
