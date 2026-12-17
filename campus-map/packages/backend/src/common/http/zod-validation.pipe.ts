import type { PipeTransform } from '@nestjs/common';
import { z } from 'zod';
import type { ProblemFieldError } from '@campus-map/shared';
import { AppException } from './app-exception';

interface ZodLikeIssue {
  code: string;
  path: PropertyKey[];
  message: string;
}

export function zodIssuesToFields(issues: readonly ZodLikeIssue[]): ProblemFieldError[] {
  return issues.map((issue) => {
    const path = issue.path
      .filter((part): part is string | number => typeof part === 'string' || typeof part === 'number')
      .map(String)
      .join('.');
    return {
      field: path || 'body',
      code: issue.code.toUpperCase(),
      message: issue.message,
    };
  });
}

/**
 * Валидация входных данных по Zod-схеме с ошибкой в формате 422 VALIDATION_ERROR.
 */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: z.ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw AppException.validation(
      zodIssuesToFields(result.error.issues),
      'Запрос не прошёл валидацию',
    );
  }
}
