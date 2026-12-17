# @campus-map/backend

Бэкенд Campus Map: модульный монолит на NestJS (`ACC`, `GEODATA`, `CONTENT`, `MOD`, `RT`) с REST `/api/v1` и собственным WebSocket-протоколом. Все DTO, коды ошибок, лимиты и интерфейсы берутся из `@campus-map/shared`.

## Запуск

```bash
# из корня репозитория
npm run build
npm run dev:backend          # tsx watch src/main.ts
npm run start -w @campus-map/backend   # после build
npm run typecheck
npm test
```

По умолчанию приложение слушает `http://localhost:3000`; API доступен под `/api/v1`, служебные `GET /health` и `GET /metrics` — без префикса.

## Переменные окружения

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `NODE_ENV` | `development` | `development` / `test` / `production` |
| `PORT` | `3000` | Порт HTTP-сервера |
| `DATABASE_URL` | `postgres://campus_map:campus_map@localhost:5432/campus_map` | Подключение к PostgreSQL + PostGIS |
| `JWT_SECRET` | dev-значение | Секрет подписи access-токенов; в production обязан быть переопределён (≥ 32 символов) |
| `CORS_ORIGINS` | пусто | Список origin через запятую; пусто — только same-origin |

Конфигурация валидируется Zod при старте (`src/config/env.ts`); некорректные значения останавливают приложение.

## Что уже сделано

### Шаг 1. Каркас NestJS и HTTP-инфраструктура

- [x] Каркас приложения NestJS (`src/main.ts`, `src/app.module.ts`, `src/app.setup.ts`) с общим `configureApp()` для запуска и e2e-тестов.
- [x] Глобальный префикс `/api/v1` из `@campus-map/shared`; `/health` и `/metrics` исключены из префикса.
- [x] Валидация окружения через Zod и типизированный `AppConfigService`.
- [x] `RequestContextMiddleware` + `RequestContextService` (AsyncLocalStorage): принимает/генерирует `X-Request-Id`, сохраняет `RequestContext` (`request_id`, `ip`, `user_agent`), всегда возвращает `X-Request-Id` в ответе.
- [x] `AppException` и глобальный `ProblemDetailsFilter`: ошибки в формате RFC 7807 `application/problem+json`, коды и HTTP-статусы из `@campus-map/shared`, `fields[]` для 422, `Retry-After` для 423/429, логирование 500 с `request_id`.
- [x] `ZodValidationPipe` для валидации тел/параметров с преобразованием issues в `ProblemDetails.fields`.
- [x] Базовые `GET /health` и `GET /metrics` (Prometheus text format, заглушка с `campus_map_info`).
- [x] Тесты: e2e по HTTP (`test/app.e2e.test.ts`), unit-тесты фильтра и пайпа (`test/problem-details.test.ts`).

### Следующие шаги

- [ ] Подключение PostgreSQL + PostGIS, миграции и health-check готовности БД.
- [ ] Модуль `ACC`: регистрация, вход, сессии (JWT + refresh), блокировка после 5 ошибок, смена пароля (FR-01, FR-02).
- [ ] Профиль и приватность (FR-03, FR-04).
- [ ] `GEODATA`: корпуса, этажи, аудитории, POI, поиск (FR-05, FR-06, FR-20).
- [ ] `CONTENT`: метки, фото, лайки, комментарии, уведомления (FR-09…FR-16).
- [ ] `MOD`: жалобы, очередь модерации, аудит-лог (FR-17, FR-18).
- [ ] `RT`: WebSocket-шлюз, комнаты, `seq`/`resume`, тикеты (FR-12, FR-15).

## Структура

```text
packages/backend/
├── src/
│   ├── main.ts                  # bootstrap
│   ├── app.module.ts            # корневой модуль, middleware, глобальный фильтр
│   ├── app.setup.ts             # configureApp/createApp
│   ├── index.ts                 # публичные экспорты пакета
│   ├── config/                  # env-схема и AppConfigService
│   ├── common/
│   │   ├── http/                # AppException, ProblemDetailsFilter, ZodValidationPipe
│   │   └── request-context/     # middleware + AsyncLocalStorage сервис
│   └── modules/
│       └── health/              # GET /health, GET /metrics
└── test/                        # e2e и unit-тесты
```

Правила: модули общаются через сервисные интерфейсы из `@campus-map/shared`, а не через таблицы друг друга (ADR-001); бизнес-ошибки бросаются как `AppException` с кодом из контракта.
