import {
  ERROR_HTTP_STATUS,
  type ApiErrorCode,
  type ProblemDetails,
  type ProblemFieldError,
} from '@campus-map/shared';

let requestCounter = 0;

/** Локальный идентификатор запроса для ProblemDetails.request_id. */
export function nextRequestId(): string {
  requestCounter += 1;
  const random = Math.random().toString(16).slice(2, 10);
  return `web-${Date.now().toString(36)}-${random}-${requestCounter}`;
}

export interface ProblemInit {
  detail?: string;
  fields?: ProblemFieldError[];
  requestId?: string;
  retryAfterSeconds?: number;
}

const DEFAULT_TITLES: Record<ApiErrorCode, string> = {
  BAD_REQUEST: 'Некорректный запрос',
  INVALID_CREDENTIALS: 'Неверный username или пароль',
  TOKEN_EXPIRED: 'Сессия истекла',
  TOKEN_INVALID: 'Требуется авторизация',
  REFRESH_TOKEN_INVALID: 'Сессия недействительна',
  FORBIDDEN_ROLE: 'Недостаточно прав',
  USER_BLOCKED: 'Пользователь заблокирован',
  MARKER_NOT_FOUND: 'Метка не найдена',
  COMMENT_NOT_FOUND: 'Комментарий не найден',
  USERNAME_TAKEN: 'Username уже занят',
  ALREADY_REPORTED: 'Вы уже жаловались на этот объект',
  MARKER_EXPIRED: 'Метка истекла',
  VALIDATION_ERROR: 'Ошибка валидации',
  WEAK_PASSWORD: 'Слишком простой пароль',
  TYPE_IMMUTABLE: 'Тип метки изменить нельзя',
  PARENT_MARKER_MISMATCH: 'Родительский комментарий относится к другой метке',
  PHOTO_NOT_UPLOADED: 'Фото не загружено',
  ACCOUNT_LOCKED: 'Аккаунт временно заблокирован',
  CAPTCHA_REQUIRED: 'Требуется проверка капчей',
  RATE_LIMITED: 'Слишком много запросов',
  INTERNAL_ERROR: 'Внутренняя ошибка сервера',
};

export function makeProblem(code: ApiErrorCode, init: ProblemInit = {}): ProblemDetails {
  const status = ERROR_HTTP_STATUS[code];
  return {
    type: `https://api.campus-map.ru/problems/${code.toLowerCase().replace(/_/g, '-')}`,
    title: DEFAULT_TITLES[code],
    status,
    code,
    request_id: init.requestId ?? nextRequestId(),
    ...(init.detail ? { detail: init.detail } : {}),
    ...(init.fields ? { fields: init.fields } : {}),
  };
}

/** Ошибка API в формате ProblemDetails (RFC 7807) + поля 422. */
export class ApiError extends Error {
  readonly problem: ProblemDetails;
  readonly retryAfterSeconds?: number;

  constructor(problem: ProblemDetails, retryAfterSeconds?: number) {
    super(problem.detail ?? problem.title);
    this.name = 'ApiError';
    this.problem = problem;
    this.retryAfterSeconds = retryAfterSeconds;
  }

  get code(): ApiErrorCode {
    return this.problem.code;
  }

  get status(): number {
    return this.problem.status;
  }

  get fields(): ProblemFieldError[] {
    return this.problem.fields ?? [];
  }

  fieldMessage(field: string): string | undefined {
    return this.fields.find((f) => f.field === field)?.message;
  }
}

export function apiError(code: ApiErrorCode, init: ProblemInit = {}): ApiError {
  return new ApiError(makeProblem(code, init), init.retryAfterSeconds);
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.problem.detail ?? error.problem.title;
  }
  if (error instanceof Error) return error.message;
  return 'Неизвестная ошибка';
}
