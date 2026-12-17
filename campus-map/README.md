# Campus Map

Монорепозиторий интерактивной карты студенческого городка по требованиям и контрактам из `lab1.md` / `lab2.md`.
Фронтенд и бэкенд живут в одном репозитории как независимые пакеты и общаются только через общий пакет контрактов.

## Структура

```text
campus-map/
├── package.json              # npm workspaces и общие скрипты
├── tsconfig.base.json        # строгие настройки TypeScript
└── packages/
    ├── shared/               # @campus-map/shared — контракты, DTO, соглашения, протоколы
    ├── backend/              # @campus-map/backend — заготовка бэкенда (NestJS)
    └── frontend/             # @campus-map/frontend — заготовка клиента (React / React Native)
```

Правила зависимостей:

- `@campus-map/shared` не зависит от Node.js, DOM, React, NestJS и других фреймворков.
- `backend` и `frontend` зависят от `@campus-map/shared`, но не друг от друга.
- Любое изменение API, DTO, кодов ошибок, лимитов или realtime-событий начинается с `packages/shared`.

## Что уже вынесено в `@campus-map/shared`

Пакет покрывает раздел `lab2.md` «Контракты API и форматы данных» и модель данных:

| Модуль | Содержимое | Источник в `lab2.md` |
|---|---|---|
| `src/base.ts` | `Uuid`, `Timestamp`, `PointDto`, `Page<T>`, `Bbox` | Базовые типы |
| `src/enums.ts` | `Role`, `MarkerType`, `ContentStatus`, `ReportReason`, `ModerationAction`, `SortOrder`, realtime-типы и др. | Базовые типы и перечисления |
| `src/dto/*` | Все DTO: пользователи, auth, метки, комментарии, жалобы, модерация, уведомления, геоданные, загрузки, realtime-тикет | Основные DTO |
| `src/contracts/conventions.ts` | HTTP/LAN-адреса PoC, production-URL, хелперы `buildApiBaseUrl`/`buildRealtimeUrl`, заголовки, JSON, `ETag`, `Idempotency-Key`, `X-Request-Id`, OpenAPI | Общие соглашения |
| `src/contracts/errors.ts` | `ProblemDetails` RFC 7807, коды ошибок, HTTP-статусы, guard-функции | Формат ошибки, Коды ошибок |
| `src/contracts/limits.ts` | Лимиты размеров, частоты, сессий, загрузок, heartbeat и reconnect | Ограничения размеров и частоты |
| `src/contracts/markers.ts` | Обязательные поля и правила по типам меток | FR-09, FR-10 |
| `src/contracts/queries.ts` | Query-параметры `GET /markers`, `/search`, `/pois`, `/notifications`, `/moderation/queue` | Таблицы методов |
| `src/contracts/endpoints.ts` | `ROUTES` с builders для path-параметров и типизированная карта `ApiEndpoints` | Таблицы методов API |
| `src/realtime/rooms.ts` | Комнаты `map:global`, `map:{building_id}`, `marker:{marker_id}`, `user:{user_id}` | Realtime-контракт |
| `src/realtime/events.ts` | Payload для каждого типа события, `DomainEvent`, `RealtimeEventMessage` | Realtime-контракт |
| `src/realtime/messages.ts` | Сообщения клиента/сервера, close-коды `4401/4403/4408/4429` | Realtime-контракт |
| `src/services/index.ts` | `AuthService`, `UsersService`, `GeoService`, `UploadsService`, `MarkersService`, `CommentsService`, `ReportsService`, `ModerationService`, `NotificationsService`, `RealtimeGateway`, `Viewer`, `RequestContext` | Сигнатуры сервисного слоя |
| `src/rules/credentials.ts` | Общая проверка username/пароля (FR-01, FR-02) | Политика паролей |

Подробности и примеры импортов — в [`packages/shared/README.md`](packages/shared/README.md).

## Команды

```bash
npm install
npm run build       # shared → backend/frontend
npm run typecheck   # проверка всех пакетов
npm test            # тесты контрактов shared
```

`@campus-map/shared` собирается в ESM + CJS + `.d.ts`, поэтому подходит и для ESM-клиентов (Vite/React), и для CommonJS-инструментов (NestJS).

## Целевой стек (из `lab2.md` и ADR)

- **Язык:** TypeScript на клиенте и сервере.
- **Бэкенд:** модульный монолит NestJS (модули `ACC`, `GEODATA`, `CONTENT`, `MOD`, `RT`), REST `/api/v1` + собственный WebSocket-протокол.
- **Данные:** PostgreSQL 16 + PostGIS + `pg_trgm`; файлы — S3-совместимое хранилище.
- **Клиент:** React (веб) и React Native (iOS/Android); карта — OpenStreetMap + Leaflet, собственный слой этажных планов.
- **Auth:** JWT access (15 мин) + ротируемый refresh (30 дней) + одноразовый WebSocket-тикет (60 с).

## Текущее состояние

- `@campus-map/shared` — реализован и покрыт тестами.
- `@campus-map/backend` — каркас NestJS, PostgreSQL/PostGIS-миграции, локальный HTTP/LAN-режим, health/metrics, RFC 7807-ошибки, Zod-валидация и модуль `ACC` (регистрация, вход, JWT + refresh, блокировки); ход работ — в [`packages/backend/README.md`](packages/backend/README.md).
- `@campus-map/frontend` — заготовка пакета; ведётся независимо от бэкенда.
