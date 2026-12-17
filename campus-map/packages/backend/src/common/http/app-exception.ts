import { HttpException } from '@nestjs/common';
import {
  ERROR_HTTP_STATUS,
  type ApiErrorCode,
  type ProblemFieldError,
} from '@campus-map/shared';

export interface AppExceptionOptions {
  detail?: string;
  fields?: ProblemFieldError[];
  retryAfterSeconds?: number;
}

/**
 * Доменная/прикладная ошибка API. Сериализуется ProblemDetailsFilter
 * в RFC 7807 с кодом из общего контракта и HTTP-статусом из ERROR_HTTP_STATUS.
 */
export class AppException extends HttpException {
  readonly code: ApiErrorCode;
  readonly detail?: string;
  readonly fields?: ProblemFieldError[];
  readonly retryAfterSeconds?: number;

  constructor(code: ApiErrorCode, options: AppExceptionOptions = {}) {
    super(
      {
        code,
        detail: options.detail,
        fields: options.fields,
      },
      ERROR_HTTP_STATUS[code],
    );
    this.code = code;
    this.detail = options.detail;
    this.fields = options.fields;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }

  static validation(fields: ProblemFieldError[], detail?: string): AppException {
    return new AppException('VALIDATION_ERROR', { fields, detail });
  }
}
