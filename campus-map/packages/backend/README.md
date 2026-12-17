# @campus-map/backend

Бэкенд Campus Map: модульный монолит на NestJS (`ACC`, `GEODATA`, `CONTENT`, `MOD`, `RT`) с REST `/api/v1` и собственным WebSocket-протоколом. Все DTO, коды ошибок, лимиты и интерфейсы берутся из `@campus-map/shared`.

## Запуск

```bash
# из корня репозитория
npm run build
npm run dev:backend          # tsx watch src/main.ts
npm run start -w @campus-map/backend   # после build
npm run db:migrate -w @campus-map/backend  # применить SQL-миграции
npm run typecheck
npm test
```

По умолчанию приложение слушает `0.0.0.0:3000` по обычному HTTP и доступно как с `localhost`, так и по IP в локальной сети (например, `http://192.168.1.42:3000/api/v1`, WebSocket — `ws://192.168.1.42:3000/ws`). API доступен под `/api/v1`, служебные `GET /health`, `GET /health/ready` и `GET /metrics` — без префикса. Домен и HTTPS для локального PoC не нужны: production-адреса (`https://api.campus-map.ru/api/v1`, `wss://...`) вынесены в `PRODUCTION_*`-константы `@campus-map/shared` и подключаются на этапе развёртывания за TLS-терминатором.

## Запуск через Podman Compose

Корневой `compose.yaml` поднимает PostgreSQL 16 + PostGIS, собирает бэкенд из `Containerfile` и автоматически применяет миграции при старте контейнера:

```bash
podman-compose -f compose.yaml up -d --build
curl http://localhost:3000/health/ready
podman-compose -f compose.yaml logs -f backend
podman-compose -f compose.yaml down        # остановить; данные в volumes сохраняются
podman-compose -f compose.yaml down -v     # остановить и удалить данные БД/загрузок
```

После изменений кода пересоздайте контейнер: `podman-compose -f compose.yaml up -d --build --force-recreate` (или сначала `down`, затем `up -d --build`).

Переменные для переопределения при запуске: `BACKEND_PORT` (по умолчанию `3000`), `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `JWT_SECRET`, `CORS_ORIGINS`, `UPLOAD_PUBLIC_URL`, `REALTIME_PUBLIC_URL`. Для реального развёртывания обязательно задайте собственный `JWT_SECRET` (≥ 32 символов) и пароль БД. Данные PostgreSQL и загруженные файлы хранятся в именованных volumes `pgdata` и `uploads`; `UPLOAD_DIR` указывает на `/app/packages/backend/uploads`.

## Переменные окружения

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `NODE_ENV` | `development` | `development` / `test` / `production` |
| `HOST` | `0.0.0.0` | Интерфейс прослушивания; `0.0.0.0` открывает доступ по LAN IP |
| `PORT` | `3000` | Порт HTTP-сервера |
| `DATABASE_URL` | `postgres://campus_map:campus_map@localhost:5432/campus_map` | Подключение к PostgreSQL + PostGIS |
| `JWT_SECRET` | dev-значение | Секрет подписи access-токенов; в production обязан быть переопределён (≥ 32 символов) |
| `CORS_ORIGINS` | `*` | Список origin через запятую; `*` разрешает локальные клиенты с любого LAN-origin, пусто — только same-origin |
| `UPLOAD_DIR` | `uploads` | Каталог локального хранилища файлов для PoC |
| `UPLOAD_PUBLIC_URL` | пусто | Базовый URL для ссылок на файлы; пусто — относительные `/api/v1/uploads/...` |
| `REALTIME_PUBLIC_URL` | пусто | Публичный WebSocket URL в ответе тикета; пусто — вычисляется из `Host` запроса (`ws://<host>/ws`) или `HOST`/`PORT` |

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

### Шаг 2. PostgreSQL + PostGIS и миграции

- [x] `DatabaseService` на `pg.Pool`: параметризованные запросы, транзакции `withTransaction`, проверка готовности `isHealthy`, корректное закрытие пула при остановке.
- [x] SQL-миграция `migrations/001_init.sql` по ER-модели: `users`, `sessions`, `buildings`, `floors`, `rooms`, `pois`, `markers`, `marker_photos`, `marker_votes`, `comments`, `notifications`, `reports`, `moderation_actions`; расширения `postgis` и `pg_trgm`, пространственные/trigram/составные индексы, CHECK-ограничения типов и полей меток, append-only триггер для аудит-лога модерации.
- [x] Раннер миграций `src/database/migrate.ts`: таблица `schema_migrations`, сортировка по имени, транзакция на миграцию, advisory lock от параллельного запуска.
- [x] Readiness-check `GET /health/ready`: проверяет `SELECT 1`, возвращает `200`/`503` и статус `database: up|down`.
- [x] Тесты готовности health-controller.

### Шаг 3. Локальный HTTP/LAN-режим PoC

- [x] Базовые адреса `@campus-map/shared` по умолчанию указывают на локальный HTTP: `API_BASE_URL = http://localhost:3000/api/v1`, `REALTIME_URL = ws://localhost:3000/ws`; production-адреса сохранены в `PRODUCTION_API_BASE_URL` / `PRODUCTION_REALTIME_URL`.
- [x] Хелперы `buildApiBaseUrl()` и `buildRealtimeUrl()` собирают URL для LAN IP и произвольного порта (например, `http://192.168.1.42:3100/api/v1`, `ws://192.168.1.42:3100/ws`); `http` автоматически соответствует `ws`.
- [x] Бэкенд слушает `HOST=0.0.0.0` и настраиваемый `PORT`; CORS по умолчанию `*` (без credentials — авторизация идёт Bearer-токеном, cookie не используются), клиентам доступны `X-Request-Id` и `Retry-After`.
- [x] `type` в ProblemDetails строится от фактического `Host`/протокола запроса (`http://<IP>:<PORT>/problems/...`), а не от production-домена.

### Шаг 4. Модуль `ACC`: аутентификация и сессии (FR-01, FR-02)

- [x] `POST /api/v1/auth/register`: нормализация и проверка username, политика пароля из `@campus-map/shared`, хеширование Argon2id, создание пользователя и сессии в транзакции, `409 USERNAME_TAKEN`.
- [x] `POST /api/v1/auth/login`: проверка пароля, `401 INVALID_CREDENTIALS`, блокировка аккаунта после 5 неудач на 15 минут (`423 ACCOUNT_LOCKED` + `Retry-After`), лимит 100 попыток/мин с IP с требованием капчи (`429 CAPTCHA_REQUIRED` + `Retry-After`).
- [x] `POST /api/v1/auth/refresh`: ротация refresh-токена; в БД хранится только SHA-256 хеш; повторное использование отозванного токена завершает все сессии пользователя; блокировка пользователя запрещает refresh.
- [x] `POST /api/v1/auth/logout`: идемпотентный отзыв сессии (требует access-токен).
- [x] `POST /api/v1/users/me/password`: проверка текущего пароля, `422 WEAK_PASSWORD`, смена хеша и отзыв всех сессий, кроме текущей.
- [x] Access-токен JWT на 15 минут с `sub`, `role`, `sid`; глобальный `JwtAuthGuard` проверяет активность сессии и блокировку пользователя по БД, публичные маршруты помечаются `@Public()`.
- [x] Миграция `migrations/002_auth.sql` (`user_login_security`, `login_rate_limits`).
- [x] Проверка капчи вынесена за интерфейс `CAPTCHA_VERIFIER`; для локального MVP используется заглушка, принимающая непустой токен (заменяется реальным провайдером в production).
- [x] Unit-тесты `AuthService`/`JwtAuthGuard` и e2e-тесты валидации/защиты маршрутов (`test/acc-auth.test.ts`, `test/app.e2e.test.ts`).

### Шаг 5. Профиль и приватность (FR-03, FR-04)

- [x] `GET /api/v1/users/me` — собственный профиль (`MeDto`).
- [x] `PATCH /api/v1/users/me` — ник, факультет, курс, аватар и частичное обновление приватности.
- [x] `GET /api/v1/users/{id}` — публичный профиль; скрытые настройками поля не попадают в ответ.
- [x] `last_seen_at` обновляется при входе и отдаётся только при `show_activity`.

### Шаг 6. Геоданные и поиск (FR-05, FR-06, FR-20)

- [x] `GET /buildings`, `GET /buildings/{id}`, `GET /buildings/{id}/floors`, `GET /floors/{id}/rooms` — PostGIS-выборки с проверкой существования.
- [x] `GET /pois` — фильтры `bbox`, `building_id`, `floor_id`, `category` и курсорная пагинация.
- [x] `GET /search?q=...` — поиск по корпусам, аудиториям и POI через `pg_trgm` (от 3 символов, до 20 результатов).
- [x] `ETag`/`If-None-Match` и `Cache-Control: public, max-age=3600` для геоэндпоинтов.
- [x] Сид-миграция `004_geo_seed.sql` с двумя корпусами, этажами, аудиториями и POI для PoC.

### Шаг 7. Загрузки для локального PoC

- [x] `POST /api/v1/uploads/presign`: проверка `purpose`, `content_type`, `size_bytes` по `UPLOAD_RULES`; планы этажей только администратору.
- [x] Локальное хранилище с подписанными URL: `PUT /api/v1/uploads/local/{token}` и `GET /api/v1/uploads/files/{token}` (TTL ссылок, проверка подписи и размера).
- [x] Проверка существования и размера фото метки перед сохранением (`PHOTO_NOT_UPLOADED`).
- [x] Зависимости для реального S3-хранилища изолированы за `UploadsService`.

### Шаг 8. Метки (FR-09, FR-11, FR-13, FR-16)

- [x] `GET /api/v1/markers`: фильтры `bbox`, `near`+`radius`, `type`, `from`/`to`, `author_id`, сортировки `recent`/`top`/`distance`, курсорная пагинация, архив `include_expired`.
- [x] `POST /api/v1/markers`: проверка полей по типу метки (обязательные поля и горизонты event/question/incident), до 5 фото с проверкой загрузки, `Idempotency-Key` на 24 часа, заголовок `Location`, событие `marker.created`.
- [x] `GET/PATCH/DELETE /api/v1/markers/{id}`: видимость `published`/`hidden`/`deleted`, `422 TYPE_IMMUTABLE`, правка только автором, мягкое удаление автором или модератором, события `marker.updated`/`marker.hidden`.
- [x] `POST/DELETE /api/v1/markers/{id}/likes` и `POST /api/v1/markers/{id}/resolve`: идемпотентные лайки, `409 MARKER_EXPIRED` для истёкших меток, закрытие вопроса автором или модератором, события `marker.likes_updated`/`marker.resolved`.
- [x] `expires_at` вычисляется сервером: event — +24 ч после начала, question — дедлайн, incident — 24 ч, announcement — 7 дней.
- [x] `RealtimeService` и миграция `005_content_rt.sql` (журнал событий с `seq`, идемпотентность, упоминания, тикеты).

### Шаг 9. Комментарии, треды и уведомления (FR-15)

- [x] `GET /api/v1/markers/{id}/comments` — корневые комментарии с `replies_count`, курсорная пагинация.
- [x] `GET /api/v1/comments/{id}/replies` — ответы на комментарий (глубина ветвления не ограничена).
- [x] `POST /api/v1/markers/{id}/comments` — новый комментарий или ответ, `422 PARENT_MARKER_MISMATCH`, `409 MARKER_EXPIRED` для истёкшей метки, событие `comment.created`.
- [x] Разбор упоминаний `@username` (до 5 на комментарий): запись в `comment_mentions`, уведомление `mention` и событие `notification.mention` в комнату `user:{id}`; автору родителя создаётся уведомление `reply`.
- [x] `DELETE /api/v1/comments/{id}` — мягкое удаление автором или модератором; дочерние комментарии сохраняются, событие `comment.hidden`.
- [x] `GET /api/v1/notifications`, `POST /api/v1/notifications/{id}/read`, `POST /api/v1/notifications/read-all` — лента уведомлений с `unread_only` и курсором.

### Шаг 10. Модерация, жалобы и роли (FR-17, FR-18, NFR-05)

- [x] `POST /api/v1/reports`: жалоба ровно на одну метку или комментарий, `409 ALREADY_REPORTED` при повторе, `409 MARKER_EXPIRED` для истёкшего контента.
- [x] Автоматическое скрытие метки/комментария при 3+ pending-жалобах с событием `marker.hidden` (`reason: auto_reports`) или `comment.hidden` и без записи в аудит-лог.
- [x] `GET /api/v1/moderation/queue`, `GET /api/v1/moderation/reports/{id}`: доступ только модератору/администратору, фильтр по статусу, предпросмотр цели, курсорная пагинация.
- [x] `POST /api/v1/moderation/actions`: `approve`/`hide`/`delete` для меток и комментариев, `block`/`unblock` для пользователей (отзыв всех сессий, событие `user.blocked`), обновление статуса жалобы (`rejected`/`resolved`), запись в append-only аудит-лог `moderation_actions`.
- [x] `GET /api/v1/moderation/actions`: аудит-лог действий с курсорной пагинацией, только модератор/админ.
- [x] `PATCH /api/v1/users/{id}/role`: назначение роли (`student`/`moderator`/`official`/`admin`) только администратором; новая роль применяется на следующем запросе (guard читает роль из БД), официальные пользователи получают `is_official: true`.

### Шаг 11. WebSocket-шлюз и realtime (FR-12, FR-15)

- [x] `POST /api/v1/realtime/ticket`: одноразовый тикет `rt_...` на 60 секунд, в БД `realtime_tickets` хранится только SHA-256 хеш; `url` строится из `REALTIME_PUBLIC_URL`, `Host` запроса (LAN IP/localhost) или `HOST`/`PORT`.
- [x] WebSocket-шлюз на `ws` по `/ws?ticket=...` (тот же HTTP-сервер и порт `3000`): недействительный/просроченный тикет — `4401`, нет доступа к комнате — `4403`, таймаут heartbeat — `4408`, превышен лимит 10 соединений на пользователя — `4429`.
- [x] Комнаты `map:global`, `map:{building_id}`, `marker:{marker_id}`, личная `user:{user_id}` (подписывается автоматически); `subscribe`/`unsubscribe`, максимум 100 комнат на пользователя; чужие `user:*` и комнаты с некорректным id отклоняются кодом `4403`.
- [x] `ping`/`pong`, heartbeat сервера каждые 20 секунд и отключение после 45 секунд тишины; лимит 20 сообщений/с на пользователя; `resume` с `since_seq` отдаёт пропущенные события без дублей, при выходе за буфер (15 минут и ≥ 10 000 событий) — `resync_required`.
- [x] События доставляются в пересекающиеся комнаты с `seq` и без дублей; `user.blocked` отправляется пользователю и закрывает его соединения.
- [x] Тесты `RealtimeGatewayService`, `RealtimeService.resume`, включая реальное WebSocket-соединение через `ws`.

### Шаг 12. Лимиты частоты и OpenAPI (NFR-05)

- [x] Сквозной rate limiting для аутентифицированных запросов: 30 записей (POST/PATCH/PUT/DELETE) и 300 чтений (GET/HEAD) в минуту на пользователя; при превышении — `429 RATE_LIMITED` с `Retry-After`; публичные маршруты имеют собственные ограничения (капча/подписанные ссылки).
- [x] `GET /api/v1/openapi.json` — OpenAPI 3.1 со всеми REST-методами, bearer-схемой, DTO, ошибками RFC 7807, расширениями `x-websocket` и `x-rate-limits`; публичный доступ без JWT.
- [x] Тест контракта проверяет полноту операций, защиту всех приватных/изменяющих методов и валидность `$ref`.

### Итог по MUST

- [x] Реализованы все MUST-требования бэкенда из `lab1.md`/`lab2.md`: FR-01…FR-07, FR-09…FR-18, FR-20 и NFR-05 (в локальном PoC — HTTP/WS без TLS; production-адреса и TLS-терминатор описаны в `@campus-map/shared`).
- [x] Внешние зависимости PoC изолированы: капча (`CAPTCHA_VERIFIER`), локальное файловое хранилище вместо S3, PostgreSQL/PostGIS для данных (при отсутствии БД модульные тесты используют моки).

## Структура

```text
packages/backend/
├── src/
│   ├── main.ts                  # bootstrap
│   ├── app.module.ts            # корневой модуль, middleware, глобальный фильтр
│   ├── app.setup.ts             # configureApp/createApp
│   ├── index.ts                 # публичные экспорты пакета
│   ├── config/                  # env-схема и AppConfigService
│   ├── database/                # DatabaseService, DatabaseModule, migrate CLI
│   ├── common/
│   │   ├── auth/                # @Public, CurrentViewer
│   │   ├── http/                # AppException, ProblemDetailsFilter, ZodValidationPipe
│   │   ├── rate-limit/          # лимиты 30 записей/300 чтений в минуту
│   │   └── request-context/     # middleware + AsyncLocalStorage сервис
│   ├── openapi/                 # генерация и отдача /api/v1/openapi.json
│   └── modules/
│       ├── acc/                 # регистрация, вход, refresh/logout, профиль, роли
│       ├── content/             # метки, комментарии, уведомления, загрузки
│       ├── geodata/             # корпуса, этажи, аудитории, POI, поиск
│       ├── mod/                 # жалобы, очередь модерации, аудит-лог
│       ├── rt/                  # WebSocket-шлюз, тикеты, журнал событий
│       └── health/              # GET /health, /health/ready, /metrics
├── migrations/                  # SQL-миграции (001_init.sql, 002_auth.sql, ...)
└── test/                        # e2e и unit-тесты
```

Миграции применяются командой `npm run db:migrate -w @campus-map/backend`; в production доступна `db:migrate:prod` по собранному `dist`.

Правила: модули общаются через сервисные интерфейсы из `@campus-map/shared`, а не через таблицы друг друга (ADR-001); бизнес-ошибки бросаются как `AppException` с кодом из контракта.
