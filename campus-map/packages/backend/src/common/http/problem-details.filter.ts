import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  CONTENT_TYPE_PROBLEM,
  HEADERS,
  type ApiErrorCode,
  type ProblemDetails,
  type ProblemFieldError,
} from '@campus-map/shared';
import { RequestContextService } from '../request-context/request-context.service';
import { AppException } from './app-exception';

const ERROR_TITLES: Record<ApiErrorCode, string> = {
  BAD_REQUEST: 'Некорректный запрос',
  INVALID_CREDENTIALS: 'Неверные учётные данные',
  TOKEN_EXPIRED: 'Токен истёк',
  TOKEN_INVALID: 'Недействительный токен',
  REFRESH_TOKEN_INVALID: 'Недействительный refresh-токен',
  FORBIDDEN_ROLE: 'Недостаточно прав',
  USER_BLOCKED: 'Пользователь заблокирован',
  MARKER_NOT_FOUND: 'Ресурс не найден',
  COMMENT_NOT_FOUND: 'Комментарий не найден',
  USERNAME_TAKEN: 'Имя пользователя занято',
  ALREADY_REPORTED: 'Жалоба уже отправлена',
  MARKER_EXPIRED: 'Метка истекла',
  VALIDATION_ERROR: 'Ошибка валидации',
  WEAK_PASSWORD: 'Слишком слабый пароль',
  TYPE_IMMUTABLE: 'Тип метки изменить нельзя',
  PARENT_MARKER_MISMATCH: 'Некорректный родительский комментарий',
  PHOTO_NOT_UPLOADED: 'Фото не загружено',
  ACCOUNT_LOCKED: 'Учётная запись заблокирована',
  CAPTCHA_REQUIRED: 'Требуется капча',
  RATE_LIMITED: 'Превышен лимит запросов',
  INTERNAL_ERROR: 'Внутренняя ошибка сервера',
};

function problemType(code: ApiErrorCode, request?: Partial<Request>): string {
  const slug = code.toLowerCase().replaceAll('_', '-');
  const host = request?.headers?.host;
  if (host) {
    const forwarded = request.headers?.['x-forwarded-proto'];
    const forwardedProto =
      typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : undefined;
    const protocol = forwardedProto === 'https' ? 'https' : (request.protocol ?? 'http');
    return `${protocol}://${host}/problems/${slug}`;
  }
  return `https://api.campus-map.ru/problems/${slug}`;
}

function inferErrorCode(status: number): ApiErrorCode {
  switch (status) {
    case 400:
      return 'BAD_REQUEST';
    case 401:
      return 'TOKEN_INVALID';
    case 403:
      return 'FORBIDDEN_ROLE';
    case 404:
      return 'MARKER_NOT_FOUND';
    case 409:
      return 'BAD_REQUEST';
    case 422:
      return 'VALIDATION_ERROR';
    case 423:
      return 'ACCOUNT_LOCKED';
    case 429:
      return 'RATE_LIMITED';
    default:
      return 'INTERNAL_ERROR';
  }
}

function extractHttpDetail(exception: HttpException): string | undefined {
  const response = exception.getResponse();
  if (typeof response === 'string') return response;
  if (typeof response === 'object' && response !== null && 'message' in response) {
    const message = (response as { message?: unknown }).message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.map(String).join('; ');
  }
  return undefined;
}

/**
 * Преобразует любые исключения в RFC 7807 application/problem+json.
 * request_id всегда берётся из RequestContext (или заголовка запроса).
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  constructor(private readonly requestContext: RequestContextService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const requestId = this.requestContext.requestId;
    let status = 500;
    let code: ApiErrorCode = 'INTERNAL_ERROR';
    let detail: string | undefined;
    let fields: ProblemFieldError[] | undefined;
    let retryAfterSeconds: number | undefined;

    if (exception instanceof AppException) {
      status = exception.getStatus();
      code = exception.code;
      detail = exception.detail;
      fields = exception.fields;
      retryAfterSeconds = exception.retryAfterSeconds;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      code = inferErrorCode(status);
      detail = status >= 500 ? undefined : extractHttpDetail(exception);
      if (status >= 500) {
        this.logger.error(
          `request_id=${requestId} ${exception.message}`,
          exception.stack,
        );
      }
    } else {
      const error = exception instanceof Error ? exception : new Error(String(exception));
      this.logger.error(`request_id=${requestId} ${error.message}`, error.stack);
    }

    if (response.headersSent) return;
    if ((status === 429 || status === 423) && retryAfterSeconds !== undefined) {
      response.setHeader(HEADERS.retryAfter, String(Math.max(0, Math.ceil(retryAfterSeconds))));
    }
    response.setHeader(HEADERS.requestId, requestId);

    const body: ProblemDetails = {
      type: problemType(code, request),
      title: ERROR_TITLES[code],
      status,
      code,
      request_id: requestId,
    };
    if (detail !== undefined) body.detail = detail;
    if (status === 422 && fields !== undefined) body.fields = fields;

    response.status(status).type(CONTENT_TYPE_PROBLEM).json(body);
  }
}
