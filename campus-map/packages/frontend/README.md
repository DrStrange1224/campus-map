# @campus-map/frontend — веб-клиент Campus Map

Мобильный веб-клиент (mobile-first, 320–1440 px): React 19 + TypeScript + Vite, карта
OpenStreetMap + Leaflet (ADR-005), контракты и ограничения берутся из `@campus-map/shared`.
Бэкенд не требуется: по умолчанию клиент работает с встроенным mock-адаптером `MockCampusApi`.

## Возможности

- **Карта (FR-05, FR-11, FR-12):** OSM-подложка и спутниковый слой, кластеризация меток,
  чипы категорий, «рядом с вами» с радиусом 100/300/1000 м, геолокация (в демо — центр кампуса),
  live-индикатор realtime-соединения и всплывающие уведомления о событиях.
- **Поиск (FR-06):** корпуса, аудитории и метки с автодополнением от 3 символов; выбор места
  центрирует карту. Поиск по номеру аудитории работает и на экране «Корпуса и этажи».
- **Метки (FR-09, FR-10):** добавление меток 4 типов (событие, вопрос, происшествие, объявление)
  с валидацией по типу, выбором точки на мини-карте, фото и черновиком в `localStorage`.
- **Детали (FR-10, FR-13, FR-14, FR-15, FR-16, FR-17):** лайки, «решён» для вопросов, репост,
  комментарии с ответами и `@упоминаниями`, жалобы на метку/комментарий.
- **Жалобы и модерация (FR-17, FR-18):** жалоба открывается в ≤2 действий, повторная жалоба
  блокируется (`ALREADY_REPORTED`), после 3 жалоб объект автоматически скрывается и попадает
  в очередь. Панель модерации доступна только ролям `moderator`/`admin`: очередь с превью цели,
  автором и причиной, действия approve/hide/delete/block c обязательной причиной и журнал аудита
  (кто / что / когда / причина). Заблокированный пользователь не может публиковать.
- **Уведомления (FR-15):** список упоминаний/ответов/модерации, переход к метке, отметка
  прочитанным, счётчик непрочитанных на вкладке.
- **Корпуса и этажи (FR-20):** список корпусов, переключение этажей без перерисовки карты
  (данные кэшируются), план этажа с номерами аудиторий, fallback «план недоступен» для этажей
  без плана и корпусов без этажей (например, стадион).
- **Профиль (FR-03, FR-04, FR-07, FR-08):** редактирование имени/факультета/курса, настройки
  приватности, смена пароля с отзывом других сессий, переключение ролей в демо-режиме,
  выход из аккаунта.
- **Локализация и доступность (NFR-06):** RU/EN без перезапуска (сохраняется в `localStorage`),
  контраст ≥ 4.5:1, интерактивные цели ≥ 44×44 px, видимый фокус, `aria`-атрибуты,
  `prefers-reduced-motion`, `safe-area-inset` для вырезов и жестовых панелей.

## Запуск

Из корня `campus-map` (npm workspaces):

```bash
npm install
npm run dev -w @campus-map/frontend       # http://localhost:5173
npm run build -w @campus-map/frontend     # tsc --noEmit && vite build → packages/frontend/dist
npm run preview -w @campus-map/frontend   # http://localhost:4173
npm run typecheck -w @campus-map/frontend
npm run test -w @campus-map/frontend      # Vitest
```

Демо-аккаунты mock API (пароль у всех `demo1234`):

| username | роль |
|---|---|
| `ivan_p` | студент |
| `anna_k`, `petya_m` | студенты |
| `maria_mod` | модератор (доступ к очереди жалоб и аудиту) |
| `dean_fkn` | официальный представитель (бейдж official) |

## Архитектура

```text
src/
  main.tsx              # bootstrap React, подключение Leaflet CSS и styles.css
  App.tsx               # состояние сессии, навигация по экранам, realtime, тосты
  styles.css            # mobile-first стили, phone-shell на десктопе, reduced-motion
  i18n.ts               # словари RU/EN, translate(), describeApiError()
  meta.ts               # метаданные типов/ролей/причин жалоб, проверки ролей
  types.ts              # UI-типы, MapFilters, MarkerDraft, buildMarkerQuery()
  api/
    types.ts            # интерфейс CampusApi, RealtimeHandlers, RealtimeStatus
    mockApi.ts          # полная реализация контрактов на in-memory seed
    mockData.ts         # корпуса, этажи, аудитории, метки, комментарии, жалобы
    httpApi.ts          # адаптер HTTP/WebSocket (VITE_USE_MOCK=false)
    errors.ts           # ApiError / ProblemDetails RFC 7807
    index.ts            # выбор адаптера (по умолчанию MockCampusApi)
  components/           # Icon, ui (TopBar, TabBar, Avatar, Tag…), ReportDialog, LeafletMaps
  screens/              # Auth, Map, Search, Filters, AddMarker, Details,
                        # Notifications, Profile, Moderation, Buildings
  utils/                # geo, format, places, draft, storage
```

### Переключение на HTTP-адаптер

По умолчанию используется `MockCampusApi` (никаких сетевых запросов к бэкенду).
Чтобы включить `createHttpCampusApi` (REST `/api/v1` + WebSocket), задайте при сборке/запуске:

```bash
VITE_USE_MOCK=false npm run dev -w @campus-map/frontend
```

Готовый пример переменных — в `packages/frontend/.env.example` (скопируйте в `.env.local`).
Vite проксирует `/api` и `/ws` на `http://localhost:3000`, поэтому относительные ссылки
на файлы и WebSocket работают и без явного `VITE_API_BASE_URL`.

### Realtime (mock)

`MockCampusApi.connect(rooms, handlers)` эмитит `connecting → online`, через ~9 с добавляет
новую метку (`marker.created`), через ~22 с — комментарий и уведомление (`comment.created`,
`notification.mention`). Действия пользователя (создание метки, скрытие модератором,
блокировка и т.д.) также транслируются подписчикам.

### Хранение на клиенте

`localStorage` с префиксом `campus-map:`: `auth` (сессия `AuthResult`), `lang`, `filters`,
`draft`. Все значения валидируются при чтении; повреждённые данные игнорируются.

## Тесты

`npm run test -w @campus-map/frontend` (Vitest):

- `utils/geo.test.ts` — гаверсинус, парсинг точки/bbox, форматирование координат;
- `utils/format.test.ts` — относительное время RU/EN, даты, инициалы, `datetime-local`;
- `utils/draft.test.ts` — валидация черновика по типам меток и сборка `CreateMarkerCommand`;
- `utils/storage.test.ts` — `localStorage` (jsdom): язык, фильтры, черновик, сессия;
- `types.test.ts` — `buildMarkerQuery()`, счётчик активных фильтров;
- `i18n.test.ts` — симметричность словарей RU/EN, подстановка параметров, ошибки API;
- `api/mockApi.test.ts` — регистрация/вход/блокировка после 5 ошибок, ротация refresh,
  смена пароля, роли, гео и поиск, CRUD меток и идемпотентность, комментарии и упоминания,
  жалобы (`ALREADY_REPORTED`, авто-скрытие после 3 жалоб), модерация и аудит, realtime,
  пагинация.
