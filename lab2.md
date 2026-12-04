# Структурная схема MVP (верхний уровень)

```plantuml
@startuml
skinparam shadowing false
skinparam defaultFontName "Segoe UI"
skinparam componentStyle rectangle
skinparam packageStyle rectangle
skinparam ArrowColor #4A4A4A
skinparam nodesep 22
skinparam ranksep 45

skinparam componentBackgroundColor #E8EEF9
skinparam componentBorderColor #5B7DB1
skinparam packageBackgroundColor #FBFCFE
skinparam packageBorderColor #9AA7B8
skinparam databaseBackgroundColor #EAF4EA
skinparam databaseBorderColor #5E8C61
skinparam cloudBackgroundColor #FFF7E6
skinparam cloudBorderColor #C9A227
hide stereotype

actor "Пользователи\nстудент · модератор" as U

package "Клиентская подсистема\niOS · Android · Web" as CL {
  component "Карта кампуса\nкорпуса · этажи · аудитории · POI" as MAP
  component "Метки\nописание · фото · 4 типа" as MARK
  component "Тред комментариев" as THREAD
  component "Фильтры и поиск\nтип · время · локация" as FILTER
  component "Вход и доступ\nusername + password" as AUTH
  component "Модерация\nжалобы · скрытие · блокировка" as MODUI
}

component "API-шлюз" as GW

package "Серверная подсистема" as BE {
  component "Аккаунты и сессии" as ACC
  component "Геоданные кампуса\nи поиск" as GEODATA
  component "Метки и комментарии" as CONTENT
  component "Модерация" as MOD
  component "WebSocket-сервер" as RT
}

package "Хранилища" as ST {
  database "PostgreSQL\n+ PostGIS" as PG
  database "Фото и планы\nэтажей (S3)" as FILES
}

cloud "OpenStreetMap\nтайлы · Nominatim" as OSM

U --> CL
CL --> GW : HTTPS REST
CL <--> RT : WSS
GW --> BE
BE --> ST
MAP ..> OSM : тайлы, геокодер
@enduml
```

## Технологический стек

- **Язык:** TypeScript на клиенте и сервере, SQL для работы с БД.
- **Клиент:** React Native для iOS/Android, React для веба.
- **Бэкенд:** Node.js + NestJS, REST API.
- **Realtime:** WebSocket.
- **Карта:** OpenStreetMap (тайлы) + Leaflet (веб и WebView на мобильных), собственный слой этажных планов; геокодер — Nominatim, поиск по кампусу — PostGIS.
- **Данные:** PostgreSQL + PostGIS, полнотекстовый поиск средствами PostgreSQL.
- **Файлы:** S3-совместимое хранилище для фото и планов этажей.

## Дерево модулей

Трёхуровневая декомпозиция проекта: уровень 1 — продукт, уровень 2 — крупные подсистемы, уровень 3 — модули внутри подсистем. Границы модулей совпадают с подсистемами структурной схемы и интерфейсами сервисного слоя.

```plantuml
@startwbs
skinparam shadowing false
skinparam defaultFontName "Segoe UI"

* Campus Map
** Клиентское приложение
*** Карта и геоданные
*** Метки
*** Комментарии
*** Фильтры и поиск
*** Профиль и доступ
*** Модерация
*** Уведомления
** API-шлюз
*** Маршрутизация
*** Проверка токенов
*** Ограничение частоты
*** Валидация и ошибки
** Серверные модули
*** ACC — аккаунты и сессии
*** GEODATA — геоданные и поиск
*** CONTENT — метки и комментарии
*** MOD — модерация
*** RT — realtime
** Хранилища
*** PostgreSQL + PostGIS
*** S3-совместимое хранилище
** Внешние сервисы
*** Картографические тайлы
*** Геокодер
@endwbs
```

## Диаграмма вариантов использования

```plantuml
@startuml
left to right direction
skinparam shadowing false
skinparam defaultFontName "Segoe UI"
skinparam actorStyle awesome
skinparam defaultFontSize 11
skinparam nodesep 8
skinparam ranksep 22
skinparam padding 2
skinparam usecaseBackgroundColor #E8EEF9
skinparam usecaseBorderColor #5B7DB1
skinparam rectangleBackgroundColor #FBFCFE
skinparam rectangleBorderColor #9AA7B8

actor "Пользователь" as USR
actor "Модератор" as MOD
actor "Система" as SYS

rectangle "Campus Map" {
  rectangle "Доступ и профиль" {
    usecase "UC-01\nЗарегистрироваться и войти" as UC01
    usecase "UC-02\nЗаполнить профиль" as UC02
    usecase "UC-03\nНастроить приватность" as UC03
  }
  rectangle "Карта и поиск" {
    usecase "UC-04\nПросмотреть карту кампуса" as UC04
    usecase "UC-05\nНайти корпус или аудиторию" as UC05
    usecase "UC-06\nОткрыть этаж и аудитории" as UC06
  }
  rectangle "Метки и обсуждение" {
    usecase "UC-07\nСоздать метку" as UC07
    usecase "UC-08\nФильтровать метки" as UC08
    usecase "UC-09\nПоделиться меткой" as UC09
    usecase "UC-10\nКомментировать метку" as UC10
    usecase "UC-11\nПожаловаться на контент" as UC11
  }
  rectangle "Модерация" {
    usecase "UC-12\nРассмотреть жалобы\nи скрыть контент" as UC12
    usecase "UC-13\nЗаблокировать пользователя" as UC13
  }
  rectangle "Системные" {
    usecase "UC-14\nДоставлять события\nв реальном времени" as UC14
    usecase "UC-15\nАвтоматически скрывать\nконтент при жалобах" as UC15
    usecase "UC-16\nУведомлять об упоминаниях" as UC16
  }
}

USR --> UC01
USR --> UC02
USR --> UC03
USR --> UC04
USR --> UC05
USR --> UC06
USR --> UC07
USR --> UC08
USR --> UC09
USR --> UC10
USR --> UC11
USR <|-- MOD
MOD --> UC12
MOD --> UC13
SYS --> UC14
SYS --> UC15
SYS --> UC16
UC06 .> UC04 : <<extend>>

' Невидимые связи только для компактной компоновки дорожек
UC03 -[hidden]-> UC12
UC08 -[hidden]-> UC16
@enduml
```

Модератор — специализация пользователя: ему доступны сценарии UC-01…UC-11 и дополнительные UC-12, UC-13.

## Диаграммы активности

Сценарий: создание метки (UC-07). Дорожки: пользователь и система.

### Основной сценарий — метка с фото

```plantuml
@startuml
skinparam shadowing false
skinparam defaultFontName "Segoe UI"
skinparam swimlaneBorderColor #9AA7B8
skinparam activityBackgroundColor #E8EEF9
skinparam activityBorderColor #5B7DB1
skinparam ArrowColor #4A4A4A

|Пользователь|
start
:Открыть форму метки;
|Система|
:Показать форму;
|Пользователь|
:Выбрать тип, ввести текст,\nприкрепить фото, указать точку;
:Нажать «Опубликовать»;
|Система|
:Проверить поля;
:Сохранить фото;
:Сохранить метку\nи координаты в PostGIS;
:Опубликовать событие\nи показать метку другим;
:Вернуть метку\nи показать автору;
|Пользователь|
stop
@enduml
```

### Альтернативный сценарий — метка без фото

```plantuml
@startuml
skinparam shadowing false
skinparam defaultFontName "Segoe UI"
skinparam swimlaneBorderColor #9AA7B8
skinparam activityBackgroundColor #E8EEF9
skinparam activityBorderColor #5B7DB1
skinparam ArrowColor #4A4A4A

|Пользователь|
start
:Открыть форму метки;
|Система|
:Показать форму;
|Пользователь|
:Заполнить тип, текст и точку,\nфото не прикреплять;
:Нажать «Опубликовать»;
|Система|
:Проверить обязательные поля;
:Сохранить метку без фото;
:Опубликовать событие\nи показать метку другим;
:Вернуть метку\nи показать автору;
|Пользователь|
stop
@enduml
```

### Исключительный сценарий — ошибка валидации

```plantuml
@startuml
skinparam shadowing false
skinparam defaultFontName "Segoe UI"
skinparam swimlaneBorderColor #9AA7B8
skinparam activityBackgroundColor #E8EEF9
skinparam activityBorderColor #5B7DB1
skinparam ArrowColor #4A4A4A

|Пользователь|
start
:Открыть форму метки;
|Система|
:Показать форму;
|Пользователь|
:Заполнить тип, текст и точку,\nпропустить обязательное поле;
:Нажать «Опубликовать»;
|Система|
:Проверить базовые поля;
:Проверить поля по типу метки;
while (Поля не валидны?) is (да)
  :Вернуть ошибку 422\nсо списком полей;
  |Пользователь|
  :Исправить данные;
  :Нажать «Опубликовать»;
  |Система|
  :Проверить поля;
endwhile (нет)
:Сохранить метку;
:Опубликовать событие\nи показать метку другим;
:Вернуть метку\nи показать автору;
|Пользователь|
stop
@enduml
```

## Модель данных (ER-диаграмма)

```mermaid
erDiagram
    USER {
        uuid id PK
        string username UK
        string password_hash
        string display_name
        string faculty
        int course
        string avatar_url
        string role "student | moderator | official | admin"
        jsonb privacy_settings
        boolean is_blocked
        timestamptz created_at
        timestamptz updated_at
    }

    SESSION {
        uuid id PK
        uuid user_id FK
        string refresh_token_hash
        timestamptz expires_at
        timestamptz revoked_at "nullable"
        timestamptz created_at
    }

    BUILDING {
        uuid id PK
        string name
        string address
        geometry outline "Polygon, SRID 4326"
    }

    FLOOR {
        uuid id PK
        uuid building_id FK
        int level
        string plan_url
    }

    ROOM {
        uuid id PK
        uuid floor_id FK
        string number
        string name
        geometry location "Point, SRID 4326"
    }

    POI {
        uuid id PK
        uuid building_id FK "nullable"
        uuid floor_id FK "nullable"
        string name
        string category
        geometry location "Point, SRID 4326"
    }

    MARKER {
        uuid id PK
        uuid author_id FK
        string type "event | question | incident | announcement"
        string text
        geometry location "Point, SRID 4326"
        string status "published | hidden | deleted"
        timestamptz event_starts_at "nullable"
        timestamptz question_deadline "nullable"
        boolean incident_is_dangerous "nullable"
        timestamptz resolved_at "nullable"
        timestamptz expires_at "вычисляется сервером по типу"
        timestamptz created_at
        timestamptz updated_at
    }

    MARKER_PHOTO {
        uuid id PK
        uuid marker_id FK
        string storage_key
        int sort_order
        timestamptz created_at
    }

    MARKER_VOTE {
        uuid id PK
        uuid marker_id FK
        uuid user_id FK
        timestamptz created_at
    }

    COMMENT {
        uuid id PK
        uuid marker_id FK
        uuid author_id FK
        uuid parent_id FK "nullable"
        string text
        string status "published | hidden | deleted"
        timestamptz created_at
    }

    NOTIFICATION {
        uuid id PK
        uuid user_id FK "получатель"
        uuid actor_id FK "nullable"
        string type "mention | reply | moderation"
        uuid marker_id FK "nullable"
        uuid comment_id FK "nullable"
        boolean is_read
        timestamptz created_at
    }

    REPORT {
        uuid id PK
        uuid reporter_id FK
        uuid marker_id FK "nullable; ровно одно из двух"
        uuid comment_id FK "nullable; ровно одно из двух"
        string reason
        string status "pending | resolved | rejected"
        timestamptz created_at
    }

    MODERATION_ACTION {
        uuid id PK
        uuid moderator_id FK
        uuid report_id FK "nullable"
        string target_type "marker | comment | user"
        uuid target_id
        string action "approve | hide | delete | block | unblock"
        string reason
        timestamptz created_at
    }

    USER ||--o{ SESSION : "открывает"
    USER ||--o{ MARKER : "создаёт"
    USER ||--o{ COMMENT : "пишет"
    USER ||--o{ MARKER_VOTE : "оценивает"
    USER ||--o{ NOTIFICATION : "получает"
    USER ||--o{ REPORT : "подаёт"
    USER ||--o{ MODERATION_ACTION : "выполняет"

    BUILDING ||--o{ FLOOR : "содержит"
    FLOOR ||--o{ ROOM : "содержит"
    BUILDING |o--o{ POI : "имеет"
    FLOOR |o--o{ POI : "имеет"

    MARKER ||--o{ MARKER_PHOTO : "имеет"
    MARKER ||--o{ MARKER_VOTE : "получает оценки"
    MARKER ||--o{ COMMENT : "обсуждается в"
    MARKER |o--o{ REPORT : "обжалуется"
    MARKER |o--o{ NOTIFICATION : "вызывает"

    COMMENT |o--o{ COMMENT : "ответ на"
    COMMENT |o--o{ REPORT : "обжалуется"
    COMMENT |o--o{ NOTIFICATION : "вызывает"

    REPORT |o--o{ MODERATION_ACTION : "приводит к"
```

Геометрия хранится в PostGIS (SRID 4326). Жалоба полиморфна: заполнен ровно один из `marker_id` / `comment_id`. Оценка уникальна в пределах пары `(marker_id, user_id)` — повторный лайк снимает предыдущий (FR-16).

### Срок жизни меток (expire time)

Метки описывают события и ситуации, которые быстро теряют актуальность. Если показывать их на карте бессрочно, карта превращается в свалку, а фильтр «рядом со мной» перестаёт быть полезным. При этом FR-13 требует хранить историю не менее семестра и давать доступ к архиву. Поэтому срок жизни — это не удаление, а момент, после которого метка перестаёт попадать в live-слой карты и остаётся в архиве.

`expires_at` вычисляется сервером при создании и при изменении полей типа; клиент не может задать его напрямую.

| Тип | Отсчёт | TTL | Пример |
|---|---|---|---|
| `event` | `event_starts_at` | 24 ч | метка о переносе пары исчезает на следующий день |
| `question` | `question_deadline` | 7 дней | вопрос доступен для ответов ещё неделю после дедлайна |
| `incident` | `created_at` | 24 ч | происшествие актуально в течение суток |
| `announcement` | `created_at` | 14 дней | объявление живёт две недели |

Правила:

- `GET /markers` по умолчанию возвращает только неистёкшие метки; для архива клиент передаёт `include_expired=true` (FR-13).
- `GET /markers/{id}` отдаёт истёкшую метку с `is_expired = true`, чтобы работали deep link и share (FR-14).
- Истёкшая метка доступна только для чтения: новые комментарии, лайки и жалобы отклоняются с `409 MARKER_EXPIRED`.
- Фоновая задача раз в минуту публикует `marker.expired` в комнаты `map:*` и `marker:{id}`; клиенты убирают метку с карты. Если событие потеряно, `resync`/`GET /markers` её уже не вернут.
- Записи не удаляются по `expires_at`: срок хранения истории — не менее семестра (FR-13); очистка и анонимизация выполняются отдельной задачей после периода хранения.
- Частичный индекс `(expires_at) WHERE status = 'published'` ускоряет выборку live-слоя.

TTL вынесены в конфигурацию (`MARKER_TTL_EVENT_H`, `MARKER_TTL_QUESTION_D` и т. д.), чтобы менять их без релиза.

## Контракты API и форматы данных

Раздел фиксирует внешний контракт между клиентом и бэкендом: транспортные соглашения, форматы данных, сигнатуры методов и правила realtime-обмена. Источник истины — OpenAPI-спецификация, генерируемая из DTO; таблицы ниже описывают тот же контракт в читаемом виде.

### Общие соглашения

| Аспект | Решение |
|---|---|
| Транспорт | HTTPS, TLS 1.2+; тело — JSON UTF-8 (`application/json`) |
| Базовый URL | `https://api.campus-map.ru/api/v1` |
| Realtime | `wss://api.campus-map.ru/ws` |
| Версионирование | префикс `/v1`; ломающие изменения — только в `/v2`, устаревшие методы помечаются заголовком `Sunset` |
| Именование полей | `snake_case` — совпадает с колонками БД, без промежуточного маппинга |
| Идентификаторы | UUID v4 в строковом виде |
| Время | RFC 3339 в UTC с суффиксом `Z`, например `2026-11-20T09:00:00Z` |
| Координаты | WGS84: `{ "lat": 55.930812, "lon": 37.791305 }`; на сервере — `geography(Point, 4326)` |
| Авторизация | `Authorization: Bearer <access_token>` для всех методов, кроме `/auth/register`, `/auth/login`, `/auth/refresh` |
| Пагинация | курсорная: `?limit=<1..100>&cursor=<opaque>`; ответ `{ "items": [...], "next_cursor": "..." \| null }` |
| Сортировка | `sort=recent` (по умолчанию), `top` (по сумме оценок, FR-16), `distance` (только с `near`, FR-07) |
| Идемпотентность | заголовок `Idempotency-Key` для `POST /markers`; повтор с тем же ключом в течение 24 ч возвращает исходный ответ |
| Кэширование | `ETag` + `If-None-Match` для геоданных (`/buildings`, `/floors`, `/pois`), `Cache-Control: public, max-age=3600` |
| Трассировка | `X-Request-Id` принимается от клиента и всегда возвращается в ответе |
| Ошибки | RFC 7807, `Content-Type: application/problem+json` |
| Спецификация | OpenAPI 3.1 генерируется из DTO и публикуется по `/api/v1/openapi.json` |

Модули API соответствуют подсистемам структурной схемы: `ACC` → `/auth`, `/users`; `GEODATA` → `/buildings`, `/floors`, `/pois`, `/search`; `CONTENT` → `/markers`, `/comments`, `/uploads`; `MOD` → `/reports`, `/moderation`; `RT` → `/realtime`, `/ws`.

#### Формат ошибки

```json
{
  "type": "https://api.campus-map.ru/problems/validation-error",
  "title": "Ошибка валидации",
  "status": 422,
  "code": "VALIDATION_ERROR",
  "detail": "Для метки типа event поле event_starts_at обязательно",
  "request_id": "req_01JB7Y6Q3K8Z9V0N4M2T5R1C8X",
  "fields": [
    { "field": "event_starts_at", "code": "REQUIRED", "message": "Укажите дату и время события" }
  ]
}
```

Обязательны `type`, `title`, `status`, `code`, `request_id`; `detail` и `fields` (только для 422) — опциональны. Для 429 и 423 возвращается заголовок `Retry-After` в секундах.

### Базовые типы и перечисления

```ts
type Uuid = string;        // UUID v4
type Timestamp = string;   // RFC 3339, UTC

interface PointDto { lat: number; lon: number }

type Role = 'student' | 'moderator' | 'official' | 'admin';
type MarkerType = 'event' | 'question' | 'incident' | 'announcement';
type ContentStatus = 'published' | 'hidden' | 'deleted';
type ReportStatus = 'pending' | 'resolved' | 'rejected';
type ReportReason = 'spam' | 'abuse' | 'misinformation' | 'forbidden' | 'other';
type ModerationAction = 'approve' | 'hide' | 'delete' | 'block' | 'unblock';
type NotificationType = 'mention' | 'reply' | 'moderation';
type SortOrder = 'recent' | 'top' | 'distance';

type RealtimeEventType =
  | 'marker.created' | 'marker.updated' | 'marker.hidden' | 'marker.resolved'
  | 'marker.expired' | 'marker.likes_updated' | 'comment.created' | 'comment.hidden'
  | 'notification.mention' | 'user.blocked' | 'resync_required';

interface Page<T> {
  items: T[];
  next_cursor: string | null;
}
```

### Основные DTO

```ts
interface UserBriefDto {
  id: Uuid;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: Role;
  is_official: boolean;          // role === 'official' → бейдж «Официально» (FR-18)
}

interface PrivacySettingsDto {
  show_faculty: boolean;         // по умолчанию false (FR-04)
  show_course: boolean;
  show_activity: boolean;
}

interface MeDto extends UserBriefDto {
  faculty: string | null;
  course: number | null;
  privacy_settings: PrivacySettingsDto;
  created_at: Timestamp;
}

interface PublicProfileDto extends UserBriefDto {
  faculty: string | null;        // null, если скрыто настройками приватности
  course: number | null;
  last_seen_at: Timestamp | null;
}

interface MarkerPhotoDto {
  id: Uuid;
  url: string;                   // подписанная CDN-ссылка, TTL 1 ч
  sort_order: number;
}

interface MarkerDto {
  id: Uuid;
  type: MarkerType;
  text: string;
  location: PointDto;
  status: ContentStatus;
  author: UserBriefDto;
  photos: MarkerPhotoDto[];
  event_starts_at: Timestamp | null;
  question_deadline: Timestamp | null;
  incident_is_dangerous: boolean | null;
  resolved_at: Timestamp | null;
  expires_at: Timestamp;         // вычисляется сервером по типу
  is_expired: boolean;           // expires_at <= now()
  likes_count: number;
  liked_by_me: boolean;
  comments_count: number;
  distance_m: number | null;     // заполняется только при запросе с near
  created_at: Timestamp;
  updated_at: Timestamp;
}

interface CommentDto {
  id: Uuid;
  marker_id: Uuid;
  parent_id: Uuid | null;
  author: UserBriefDto;
  text: string;
  status: ContentStatus;
  mentions: UserBriefDto[];
  replies_count: number;
  created_at: Timestamp;
}

interface ReportDto {
  id: Uuid;
  reporter: UserBriefDto;
  target: { type: 'marker' | 'comment'; id: Uuid; preview: string };
  reason: ReportReason;
  status: ReportStatus;
  created_at: Timestamp;
}

interface ModerationActionDto {
  id: Uuid;
  moderator: UserBriefDto;
  report_id: Uuid | null;
  target_type: 'marker' | 'comment' | 'user';
  target_id: Uuid;
  action: ModerationAction;
  reason: string;
  created_at: Timestamp;
}

interface NotificationDto {
  id: Uuid;
  type: NotificationType;
  actor: UserBriefDto | null;
  marker_id: Uuid | null;
  comment_id: Uuid | null;
  is_read: boolean;
  created_at: Timestamp;
}

interface BuildingDto {
  id: Uuid;
  name: string;
  address: string;
  outline: { type: 'Polygon'; coordinates: number[][][] }; // GeoJSON
  floors_count: number;
}

interface FloorDto {
  id: Uuid;
  building_id: Uuid;
  level: number;
  plan_url: string | null;       // null → «план недоступен» (FR-20)
}

interface RoomDto {
  id: Uuid;
  floor_id: Uuid;
  number: string;
  name: string;
  location: PointDto;
}

interface PoiDto {
  id: Uuid;
  building_id: Uuid | null;
  floor_id: Uuid | null;
  name: string;
  category: string;              // открытый справочник: canteen, library, entrance, atm, ...
  location: PointDto;
}

interface SearchResultDto {
  kind: 'building' | 'room' | 'poi';
  id: Uuid;
  title: string;
  subtitle: string | null;
  location: PointDto;
  building_id: Uuid | null;
}
```

### Аутентификация и сессии

Access-токен — JWT (15 мин), refresh-токен — непрозрачная строка (30 дней), в БД хранится только её хеш (`SESSION.refresh_token_hash`).

```json
// payload access-токена
{ "sub": "0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e70", "role": "student", "sid": "0190f3c2-...", "iat": 1763600000, "exp": 1763600900 }
```

| Метод и путь | Назначение | Тело запроса | Успех | Ошибки |
|---|---|---|---|---|
| `POST /auth/register` | Регистрация (FR-01) | `{ username, password, display_name? }` | `201 AuthResult` | `409 USERNAME_TAKEN`, `422 VALIDATION_ERROR` |
| `POST /auth/login` | Вход (FR-01, FR-02) | `{ username, password, captcha_token? }` | `200 AuthResult` | `401 INVALID_CREDENTIALS`, `423 ACCOUNT_LOCKED`, `429 CAPTCHA_REQUIRED` |
| `POST /auth/refresh` | Ротация пары токенов | `{ refresh_token }` | `200 AuthResult` | `401 REFRESH_TOKEN_INVALID` |
| `POST /auth/logout` | Отзыв сессии (идемпотентно) | `{ refresh_token }` | `204` | `401` |
| `POST /users/me/password` | Смена пароля (FR-02) | `{ current_password, new_password }` | `204` | `401 INVALID_CREDENTIALS`, `422 WEAK_PASSWORD` |

```ts
interface AuthResult {
  user: MeDto;
  access_token: string;   // JWT, 15 минут
  token_type: 'Bearer';
  expires_in: 900;
  refresh_token: string;  // 30 дней, ротация при каждом refresh
}
```

`AuthResult` приходит и на регистрацию, и на вход, и на refresh — клиенту не нужно ветвление логики. Старый refresh-токен после ротации отзывается; повторное использование отозванного токена завершает все сессии пользователя. Смена пароля отзывает все сессии, кроме текущей (FR-02).

### Профиль и приватность

| Метод и путь | Назначение | Доступ |
|---|---|---|
| `GET /users/me` | Свой профиль целиком (`MeDto`) | авторизован |
| `PATCH /users/me` | Профиль, аватар, приватность (FR-03, FR-04) | автор |
| `GET /users/{id}` | Публичный профиль (`PublicProfileDto`) | авторизован |

```json
// PATCH /users/me
{
  "display_name": "Иван Петров",
  "faculty": "ФКН",
  "course": 2,
  "avatar_url": "https://cdn.campus-map.ru/avatars/0190f3c2.jpg",
  "privacy_settings": { "show_faculty": true, "show_course": false, "show_activity": false }
}
```

Скрытые поля не просто вырезаются из ответа — они не попадают в публичный DTO и в результаты поиска по пользователям (FR-04).

### Геоданные и поиск

| Метод и путь | Назначение | Параметры | FR |
|---|---|---|---|
| `GET /buildings` | Корпуса с контурами | — | FR-05 |
| `GET /buildings/{id}` | Один корпус | — | FR-05 |
| `GET /buildings/{id}/floors` | Этажи корпуса | — | FR-20 |
| `GET /floors/{id}/rooms` | Аудитории этажа | — | FR-20 |
| `GET /pois` | Точки интереса | `bbox`, `building_id`, `floor_id`, `category` | FR-05 |
| `GET /search` | Автодополнение по корпусам, аудиториям, POI | `q` (≥ 3 символа), `limit` ≤ 20 | FR-06 |

```json
// GET /search?q=305
{
  "items": [
    { "kind": "room", "id": "0190f3d1-...", "title": "Аудитория 305",
      "subtitle": "Корпус Б, 3 этаж", "location": { "lat": 55.931004, "lon": 37.790211 },
      "building_id": "0190f3a0-..." }
  ],
  "next_cursor": null
}
```

Геоданные меняются только администратором и отдаются с `ETag`; клиент кэширует их локально и переиспользует между сессиями. Ответ `/search` ограничен 500 мс (FR-06) и не включает скрытые объекты.

### Загрузка файлов

Двухшаговая схема: клиент получает предподписанный URL, заливает файл напрямую в S3, затем передаёт `storage_key` в теле создания/редактирования сущности.

| Метод и путь | Тело | Ответ |
|---|---|---|
| `POST /uploads/presign` | `{ purpose, content_type, size_bytes }` | `{ upload_url, method: "PUT", storage_key, expires_at, max_size_bytes }` |

| `purpose` | Ограничения | Кто |
|---|---|---|
| `marker_photo` | `image/jpeg \| png \| webp`, ≤ 5 МБ, ≤ 5 на метку (FR-11) | студент |
| `avatar` | `image/jpeg \| png \| webp`, ≤ 2 МБ | студент |
| `floor_plan` | `image/png \| image/svg+xml \| application/pdf`, ≤ 10 МБ (FR-20) | админ |

Сервер проверяет существование и размер объекта в S3 перед сохранением метки; при расхождении — `422 PHOTO_NOT_UPLOADED`.

### Метки

| Метод и путь | Назначение | Доступ | FR |
|---|---|---|---|
| `GET /markers` | Лента/карта с фильтрами | авторизован | FR-05, FR-07, FR-12, FR-13 |
| `POST /markers` | Создание метки | авторизован, не заблокирован | FR-09, FR-10, FR-11 |
| `GET /markers/{id}` | Карточка метки (deep link, share) | авторизован | FR-14 |
| `PATCH /markers/{id}` | Правка текста, точки, фото, полей типа | автор | FR-11 |
| `DELETE /markers/{id}` | Мягкое удаление (`status = deleted`) | автор, модератор | FR-18 |
| `POST /markers/{id}/likes` | Поставить лайк | авторизован | FR-16 |
| `DELETE /markers/{id}/likes` | Снять лайк | авторизован | FR-16 |
| `POST /markers/{id}/resolve` | Закрыть вопрос как «решённый» | автор вопроса, модератор | FR-16 |

Параметры `GET /markers`:

| Параметр | Формат | Смысл |
|---|---|---|
| `bbox` | `minLat,minLon,maxLat,maxLon` | метки в видимой области карты; взаимоисключающий с `near` |
| `near` + `radius` | `lat,lon`; `100 \| 300 \| 1000` м | «рядом со мной», сортировка по расстоянию (FR-07) |
| `type` | `event,question,incident,announcement` | фильтр по типам, комбинируется с остальными (FR-13) |
| `from`, `to` | `Timestamp` | период по `created_at`, включая архив (FR-13) |
| `author_id` | `Uuid` | метки конкретного автора |
| `sort` | `recent \| top \| distance` | `distance` требует `near` |
| `include_hidden` | `boolean` | только модератор: показать скрытые метки |
| `include_expired` | `boolean` | архив: включить истёкшие метки (по умолчанию `false`) |

```json
// POST /markers  (Idempotency-Key: 9f1c...)
{
  "type": "event",
  "text": "Перенос пары по матанализу в 305",
  "location": { "lat": 55.930812, "lon": 37.791305 },
  "event_starts_at": "2026-11-20T09:00:00Z",
  "photos": [
    { "storage_key": "markers/2026/11/0190f3c2-ab12.jpg", "sort_order": 0 }
  ]
}
```

```json
// 201 Created, Location: /api/v1/markers/0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e70
{
  "id": "0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e70",
  "type": "event",
  "text": "Перенос пары по матанализу в 305",
  "location": { "lat": 55.930812, "lon": 37.791305 },
  "status": "published",
  "author": { "id": "0190f3a1-...", "username": "ivan_p", "display_name": "Иван Петров",
              "avatar_url": null, "role": "student", "is_official": false },
  "photos": [ { "id": "0190f3c3-...", "url": "https://cdn.campus-map.ru/...?sig=...", "sort_order": 0 } ],
  "event_starts_at": "2026-11-20T09:00:00Z",
  "question_deadline": null,
  "incident_is_dangerous": null,
  "resolved_at": null,
  "expires_at": "2026-11-21T09:00:00Z",
  "is_expired": false,
  "likes_count": 0,
  "liked_by_me": false,
  "comments_count": 0,
  "distance_m": null,
  "created_at": "2026-11-19T10:12:00Z",
  "updated_at": "2026-11-19T10:12:00Z"
}
```

Правила валидации, зависящие от типа (FR-09, FR-10):

| Тип | Обязательные поля | Проверка |
|---|---|---|
| `event` | `event_starts_at` | дата в будущем, ≤ 1 года вперёд |
| `question` | `question_deadline` | позже `now`, ≤ 30 дней |
| `incident` | `incident_is_dangerous` | `true` / `false`, обязательно явно |
| `announcement` | — | только базовые поля |

Общие ограничения: `text` 1–2000 символов, `photos` ≤ 5, `location` обязательна. `type` после публикации не меняется (`422 TYPE_IMMUTABLE`, FR-09).

Правила видимости: `published` — всем авторизованным; `hidden` — автору и модераторам с пометкой «скрыто»; `deleted` — только модераторам в аудит-логе. Для остальных `hidden`/`deleted` отдаётся `404 MARKER_NOT_FOUND`, чтобы не раскрывать факт существования контента. `expires_at` — не статус, а вычисляемый признак: истёкшая метка остаётся `published` для архива и прямой ссылки, но не попадает в live-ленту и на карту без `include_expired=true`.

### Комментарии

| Метод и путь | Назначение | Тело | FR |
|---|---|---|---|
| `GET /markers/{id}/comments` | Корневые комментарии треда + `replies_count` | `limit`, `cursor` | FR-15 |
| `GET /comments/{id}/replies` | Ответы на комментарий | `limit`, `cursor` | FR-15 |
| `POST /markers/{id}/comments` | Новый комментарий или ответ | `{ text, parent_id? }` | FR-15 |
| `DELETE /comments/{id}` | Мягкое удаление, дети скрываются, но сохраняются | — | FR-15, FR-18 |

```json
// POST /markers/0190f3c2-.../comments
{ "text": "@ivan_p аудитория 312, вход со двора", "parent_id": null }
```

Упоминания `@username` разбираются на сервере: не более 5 на комментарий, каждый получает `notification.mention` ≤ 5 с (FR-15). `parent_id` должен принадлежать той же метке, иначе `422 PARENT_MARKER_MISMATCH`. Глубина ответов не ограничена, но клиент сворачивает ветки глубже второго уровня.

### Жалобы и модерация

| Метод и путь | Назначение | Доступ | FR |
|---|---|---|---|
| `POST /reports` | Жалоба на метку или комментарий | авторизован | FR-17 |
| `GET /moderation/queue` | Очередь жалоб с предпросмотром объекта | модератор | FR-17, FR-18 |
| `GET /moderation/reports/{id}` | Одна жалоба с контекстом | модератор | FR-18 |
| `POST /moderation/actions` | Решение модератора | модератор, админ | FR-18 |
| `GET /moderation/actions` | Аудит-лог действий | модератор, админ | FR-18, NFR-05 |

```json
// POST /reports — ровно одно из marker_id / comment_id
{ "marker_id": "0190f3c2-...", "reason": "misinformation" }
```

```json
// POST /moderation/actions
{ "report_id": "0190f4b0-...", "target_type": "marker", "target_id": "0190f3c2-...",
  "action": "hide", "reason": "Недостоверная информация о переносе пары" }
```

Семантика `action`:

| Действие | Эффект | Жалоба |
|---|---|---|
| `approve` | контент оставлен без изменений | `rejected` |
| `hide` | `status = hidden`, объект исчезает из лент | `resolved` |
| `delete` | `status = deleted`, данные остаются для аудита | `resolved` |
| `block` / `unblock` | блокировка пользователя: сессии отзываются, публикация запрещена | связанные жалобы `resolved` |

Автоматическое скрытие при 3+ жалобах (FR-17) выполняется системой без записи в `MODERATION_ACTION` (у неё нет `moderator_id`), но объект сразу попадает в очередь и отдаётся в ленте с `status = hidden` автору и модераторам. Повторная жалоба того же пользователя на тот же объект — `409 ALREADY_REPORTED`.

### Уведомления

| Метод и путь | Назначение |
|---|---|
| `GET /notifications` | Лента уведомлений, `unread_only=true` для непрочитанных |
| `POST /notifications/{id}/read` | Отметить прочитанным (`204`) |
| `POST /notifications/read-all` | Отметить всё прочитанным (`204`) |

### Realtime-контракт (WebSocket)

Подключение двухшаговое: короткоживущий тикет вместо access-токена в URL, чтобы токен не попадал в логи и историю.

```json
// POST /realtime/ticket → 201
{ "ticket": "rt_01JB7Y...", "expires_in": 60, "url": "wss://api.campus-map.ru/ws" }
```

После установки соединения клиент подписывается на комнаты:

| Комната | Что приходит |
|---|---|
| `map:global` | новые метки всего кампуса (FR-12) |
| `map:{building_id}` | метки конкретного корпуса |
| `marker:{marker_id}` | новые/скрытые комментарии, лайки, статус «решено» |
| `user:{user_id}` | личные уведомления; сервер подписывает автоматически |

Сообщения клиента:

```json
{ "op": "subscribe",   "rooms": ["map:global", "marker:0190f3c2-..."] }
{ "op": "unsubscribe", "rooms": ["map:global"] }
{ "op": "resume",      "since_seq": 18422 }
{ "op": "ping" }
```

Сообщения сервера:

```json
{ "op": "event", "id": "evt_01JB7Z...", "seq": 18423, "type": "marker.created",
  "ts": "2026-11-19T10:12:01Z", "payload": { "id": "0190f3c2-...", "type": "event", "...": "MarkerDto" } }
```

| Тип события | Payload | Кому |
|---|---|---|
| `marker.created` | `MarkerDto` | `map:*`, автору |
| `marker.updated` | `{ marker: MarkerDto, changed_fields: string[] }` | `map:*`, `marker:{id}` |
| `marker.hidden` | `{ marker_id, reason: 'moderation' \| 'auto_reports' }` | `map:*`, `marker:{id}` |
| `marker.resolved` | `{ marker_id, resolved_at }` | `map:*`, `marker:{id}` |
| `marker.expired` | `{ marker_id, expires_at }` | `map:*`, `marker:{id}` |
| `marker.likes_updated` | `{ marker_id, likes_count }` | `marker:{id}` |
| `comment.created` | `CommentDto` | `marker:{id}` |
| `comment.hidden` | `{ comment_id, marker_id }` | `marker:{id}` |
| `notification.mention` | `NotificationDto` | `user:{id}` |
| `user.blocked` | `{ user_id }` | `user:{id}` |
| `resync_required` | `{ last_available_seq }` | инициатор `resume` |

Гарантии доставки:

- Каждое событие имеет монотонный `seq`. Сервер хранит буфер последних 15 минут (не менее 10 000 событий).
- После реконнекта клиент отправляет `resume` с последним полученным `seq`; пропущенные события приходят пачкой, дублей нет (FR-12).
- Если `seq` старше буфера — приходит `resync_required`, клиент перезагружает видимое окно через `GET /markers`.
- Переподключение: экспоненциальная задержка 0,5 → 1 → 2 → 3 с (потолок 3 с, FR-12) с джиттером; heartbeat `ping` каждые 20 с, разрыв при отсутствии ответа 45 с.
- Коды закрытия: `4401` недействительный тикет, `4403` нет доступа к комнате, `4408` таймаут heartbeat, `4429` превышен лимит подключений.

### Сигнатуры сервисного слоя

HTTP-контракт — внешняя граница; внутри NestJS модули общаются через интерфейсы. Они же служат контрактом для тестов и для замены транспорта (например, добавления gRPC для внутренних вызовов).

```ts
interface RequestContext { request_id: string; ip: string; user_agent: string }
interface Viewer { id: Uuid; role: Role; session_id: Uuid }
interface PageQuery { cursor?: string; limit?: number }

interface ListMarkersQuery extends PageQuery {
  bbox?: [number, number, number, number];
  near?: { lat: number; lon: number; radius_m: 100 | 300 | 1000 };
  types?: MarkerType[];
  from?: Timestamp;
  to?: Timestamp;
  author_id?: Uuid;
  sort?: SortOrder;
  include_hidden?: boolean;
  include_expired?: boolean;
}

interface UpdateProfileInput {
  display_name?: string;
  faculty?: string | null;
  course?: number | null;
  avatar_url?: string | null;
  privacy_settings?: Partial<PrivacySettingsDto>;
}

interface UpdateMarkerCommand {
  text?: string;
  location?: PointDto;
  event_starts_at?: Timestamp;
  question_deadline?: Timestamp;
  incident_is_dangerous?: boolean;
  photos?: { storage_key: string; sort_order: number }[];
}

interface AuthService {
  register(input: { username: string; password: string; display_name?: string },
           ctx: RequestContext): Promise<AuthResult>;
  login(input: { username: string; password: string; captcha_token?: string },
        ctx: RequestContext): Promise<AuthResult>;
  refresh(refreshToken: string): Promise<AuthResult>;
  logout(refreshToken: string): Promise<void>;
  changePassword(viewer: Viewer,
                 input: { current_password: string; new_password: string }): Promise<void>;
}

interface UsersService {
  me(viewer: Viewer): Promise<MeDto>;
  updateMe(viewer: Viewer, patch: UpdateProfileInput): Promise<MeDto>;
  publicProfile(id: Uuid): Promise<PublicProfileDto>;
}

interface GeoService {
  buildings(): Promise<BuildingDto[]>;
  floors(buildingId: Uuid): Promise<FloorDto[]>;
  rooms(floorId: Uuid): Promise<RoomDto[]>;
  pois(query: { bbox?: string; building_id?: Uuid; floor_id?: Uuid; category?: string }
       & PageQuery): Promise<Page<PoiDto>>;
  search(q: string, limit: number): Promise<SearchResultDto[]>;
}

interface UploadsService {
  presign(input: { purpose: 'marker_photo' | 'avatar' | 'floor_plan';
                   content_type: string; size_bytes: number },
          viewer: Viewer): Promise<{ upload_url: string; method: 'PUT';
                                     storage_key: string; expires_at: Timestamp;
                                     max_size_bytes: number }>;
}

interface MarkersService {
  list(query: ListMarkersQuery, viewer: Viewer): Promise<Page<MarkerDto>>;
  get(id: Uuid, viewer: Viewer): Promise<MarkerDto>;
  create(cmd: CreateMarkerCommand, viewer: Viewer, idempotencyKey?: string): Promise<MarkerDto>;
  update(id: Uuid, cmd: UpdateMarkerCommand, viewer: Viewer): Promise<MarkerDto>;
  remove(id: Uuid, viewer: Viewer): Promise<void>;
  like(id: Uuid, viewer: Viewer): Promise<{ likes_count: number; liked_by_me: boolean }>;
  unlike(id: Uuid, viewer: Viewer): Promise<{ likes_count: number; liked_by_me: boolean }>;
  resolve(id: Uuid, viewer: Viewer): Promise<MarkerDto>;
}

interface CreateMarkerCommand {
  type: MarkerType;
  text: string;
  location: PointDto;
  event_starts_at?: Timestamp;
  question_deadline?: Timestamp;
  incident_is_dangerous?: boolean;
  photos?: { storage_key: string; sort_order: number }[];
}

interface CommentsService {
  list(markerId: Uuid, query: PageQuery, viewer: Viewer): Promise<Page<CommentDto>>;
  replies(commentId: Uuid, query: PageQuery, viewer: Viewer): Promise<Page<CommentDto>>;
  create(markerId: Uuid, cmd: { text: string; parent_id?: Uuid },
         viewer: Viewer): Promise<CommentDto>;
  remove(commentId: Uuid, viewer: Viewer): Promise<void>;
}

interface ReportsService {
  create(cmd: { marker_id?: Uuid; comment_id?: Uuid; reason: ReportReason },
         viewer: Viewer): Promise<ReportDto>;
  queue(query: PageQuery & { status?: ReportStatus },
        viewer: Viewer): Promise<Page<ReportDto>>;
}

interface ModerationService {
  apply(cmd: { report_id?: Uuid; target_type: 'marker' | 'comment' | 'user';
               target_id: Uuid; action: ModerationAction; reason: string },
        viewer: Viewer): Promise<ModerationActionDto>;
  history(query: PageQuery, viewer: Viewer): Promise<Page<ModerationActionDto>>;
}

interface NotificationsService {
  list(query: PageQuery & { unread_only?: boolean },
       viewer: Viewer): Promise<Page<NotificationDto>>;
  markRead(id: Uuid, viewer: Viewer): Promise<void>;
  markAllRead(viewer: Viewer): Promise<void>;
}

interface RealtimeGateway {
  issueTicket(viewer: Viewer): Promise<{ ticket: string; expires_in: number }>;
  publish(event: DomainEvent): Promise<void>;
  connect(ticket: string, socket: Socket): Promise<void>;
}

interface DomainEvent<T = unknown> {
  id: string;
  seq: number;
  type: RealtimeEventType;
  occurred_at: Timestamp;
  rooms: string[];
  payload: T;
}
```

`Socket` — WebSocket-соединение (библиотека `ws` или Socket.IO), здесь показан усечённо: методы `send`, `close`, `on` и хранение набора комнат.

### Коды ошибок

| HTTP | `code` | Когда |
|---|---|---|
| 400 | `BAD_REQUEST` | некорректный синтаксис запроса, битый JSON |
| 401 | `INVALID_CREDENTIALS` | неверный username или пароль (без раскрытия, что именно) |
| 401 | `TOKEN_EXPIRED` / `TOKEN_INVALID` | истёк или повреждён access-токен |
| 401 | `REFRESH_TOKEN_INVALID` | refresh-токен отозван или неизвестен |
| 403 | `FORBIDDEN_ROLE` | действие недоступно роли |
| 403 | `USER_BLOCKED` | пользователь заблокирован (FR-18) |
| 404 | `MARKER_NOT_FOUND` / `COMMENT_NOT_FOUND` | объект отсутствует или скрыт от зрителя |
| 409 | `USERNAME_TAKEN` | username занят (FR-01) |
| 409 | `ALREADY_REPORTED` | повторная жалоба на тот же объект (FR-17) |
| 409 | `MARKER_EXPIRED` | попытка комментировать, лайкнуть или пожаловаться на истёкшую метку |
| 422 | `VALIDATION_ERROR` | поля не прошли проверку, `fields[]` содержит детали |
| 422 | `WEAK_PASSWORD` | пароль короче 8 символов или совпадает с username (FR-02) |
| 422 | `TYPE_IMMUTABLE` | попытка изменить тип метки (FR-09) |
| 422 | `PARENT_MARKER_MISMATCH` | `parent_id` относится к комментарию другой метки |
| 422 | `PHOTO_NOT_UPLOADED` | `storage_key` не найден в S3 или превышает лимит |
| 423 | `ACCOUNT_LOCKED` | 5 неверных попыток входа, блокировка 15 мин (FR-02) |
| 429 | `CAPTCHA_REQUIRED` | ≥ 100 попыток входа в минуту с IP (NFR-05) |
| 429 | `RATE_LIMITED` | превышен общий лимит запросов |
| 500 | `INTERNAL_ERROR` | непредвиденная ошибка, `request_id` для поддержки |

Ограничения размеров и частоты:

| Объект | Ограничение |
|---|---|
| `username` | 3–32 символа, `[a-z0-9._-]`, приведение к нижнему регистру |
| `password` | 8–72 символа, не равен `username` (FR-02) |
| `display_name` | 1–50 символов |
| `marker.text` | 1–2000 символов |
| `comment.text` | 1–1000 символов, ≤ 5 упоминаний |
| Фото метки | ≤ 5 файлов, ≤ 5 МБ каждый, JPEG/PNG/WebP (FR-11) |
| Аватар | ≤ 2 МБ |
| `limit` страницы | 1–100, по умолчанию 20 |
| `q` поиска | ≥ 3 символов (FR-06) |
| Запись (POST/PATCH/DELETE) | 30 запросов/мин на пользователя |
| Чтение | 300 запросов/мин на пользователя |
| Вход | 5 неудач/15 мин на аккаунт; 100 попыток/мин с IP → капча |
| WebSocket | 10 соединений и 100 комнат на пользователя, 20 сообщений/с |

### Трассировка требований на API

| FR | Методы |
|---|---|
| FR-01, FR-02 | `POST /auth/*`, `POST /users/me/password` |
| FR-03, FR-04 | `GET/PATCH /users/me`, `GET /users/{id}` |
| FR-05 | `GET /buildings`, `GET /pois`, `GET /markers?bbox=` |
| FR-06 | `GET /search` |
| FR-07 | `GET /markers?near=&radius=` |
| FR-09, FR-10, FR-11 | `POST /uploads/presign`, `POST /markers`, `PATCH /markers/{id}` |
| FR-12 | `POST /realtime/ticket`, WS `marker.created`, `resume` |
| FR-13 | `GET /markers?type=&from=&to=` |
| FR-14 | `GET /markers/{id}` + deep link `https://campus-map.ru/m/{id}` |
| FR-15 | `/markers/{id}/comments`, `/comments/{id}/replies`, WS `comment.created` |
| FR-16 | `POST/DELETE /markers/{id}/likes`, `POST /markers/{id}/resolve`, `sort=top` |
| FR-17 | `POST /reports`, `GET /moderation/queue` |
| FR-18 | `POST /moderation/actions`, `GET /moderation/actions` |
| FR-20 | `GET /buildings/{id}/floors`, `GET /floors/{id}/rooms` |
| FR-08, FR-19 | не реализуются в MVP (Won't) — эндпоинтов нет |
| NFR-03, NFR-04 | health-check `GET /health`, метрики `GET /metrics` (внутренняя сеть) |
| NFR-05 | TLS, JWT, `423`/`429`, аудит-лог `GET /moderation/actions` |

---

## Архитектурные решения (ADR)

Раздел фиксирует ключевые архитектурные решения MVP, принятые на основе требований из `lab1.md` и схемы из предыдущих разделов. Названия ADR сформулированы как вопросы, на которые отвечает принятое решение; последствия перечислены явно, чтобы при развитии проекта было видно, что можно менять, а что связано обязательствами.

| ADR | Вопрос | Решение | Ключевые требования |
|---|---|---|---|
| ADR-001 | Монолит или микросервисы? | Модульный монолит на NestJS: REST + отдельный WebSocket-шлюз | NFR-03, NFR-04, FR-12 |
| ADR-002 | Какую СУБД использовать для данных и геометрии? | PostgreSQL + PostGIS как единое хранилище | FR-05, FR-07, FR-13, FR-20, NFR-05 |
| ADR-003 | Как доставлять события в реальном времени? | Собственный WebSocket-протокол с комнатами, `seq` и `resume` | FR-12, FR-15, NFR-04 |
| ADR-004 | Как устроить аутентификацию и сессии? | JWT access-токен + ротируемый refresh-токен в БД | FR-01, FR-02, NFR-05 |
| ADR-005 | Какой картографический сервис использовать? | OpenStreetMap + Leaflet + собственный слой этажных планов | FR-05, FR-06, FR-20, NFR-01, NFR-02 |

### ADR-001: Монолит или микросервисы?

**Статус:** Принято

**Контекст:** MVP включает 20 FR и 17 user stories, которые должна реализовать небольшая команда в сжатые сроки. Подсистемы уже выделены на структурной схеме: `ACC`, `GEODATA`, `CONTENT`, `MOD`, `RT`. При этом реалтайм-канал обязан выдерживать ≥ 500 событий/с и ≥ 1 000 одновременных сессий (NFR-04, Could), а доступность сервиса — не ниже 99,5% (NFR-03, Should). Требуется единый язык разработки и быстрый цикл изменений: контракт API и модель данных ещё будут уточняться после первых пользователей.

**Рассмотренные альтернативы:**
1. **Микросервисы** (отдельные сервисы для аккаунтов, геоданных, контента, модерации и realtime) — независимое масштабирование, но распределённые транзакции, несколько деплоев, service discovery и повышенные требования к DevOps.
2. **Serverless / BaaS** (Firebase, Supabase) — быстрый старт и готовая авторизация, но привязка к зарубежному вендору, вопросы размещения персональных данных по 152-ФЗ и ограниченная кастомизация модерации и realtime-протокола.
3. **Модульный монолит** на NestJS с жёсткими границами модулей — один деплой, общие DTO и транзакции, возможность позже вынести отдельные модули без переписывания бизнес-логики.

**Принятое решение:** Используем модульный монолит на Node.js + NestJS. Модули соответствуют подсистемам структурной схемы и общаются через интерфейсы сервисного слоя, а не напрямую через таблицы. HTTP-трафик идёт через REST API `/api/v1`, realtime — через отдельный WebSocket-шлюз в том же приложении. При росте нагрузки первым выносится модуль `RT`, так как он единственный требует состояния соединений.

**Последствия:**
- **Упрощается:** транзакции (например, жалоба + действие модератора + запись аудит-лога), единый деплой и мониторинг, переиспользование DTO и OpenAPI, отладка сквозных сценариев.
- **Усложняется:** независимое масштабирование подсистем; появляется риск «размывания» границ модулей при спешке; WebSocket-шлюз требует отдельного внимания при горизонтальном масштабировании.
- **Риски:** связанность модулей и рост времени сборки/тестов; при выходе за 1 000 сессий (NFR-04) потребуется вынос realtime и общий брокер событий; отказ процесса затрагивает все подсистемы сразу, поэтому нужны health-check, быстрый рестарт и резервные копии (RTO ≤ 30 мин, NFR-03).

**Роль агента:** Агент предложил три варианта (микросервисы, serverless, монолит) и по умолчанию склонялся к микросервисам как «правильной» архитектуре. Мы попросили оценить стоимость эксплуатации для команды из 3–4 человек и напомнили, что NFR-04 имеет приоритет Could, а не Must. После пересчёта агент рекомендовал модульный монолит. Мы самостоятельно зафиксировали правило «модуль не читает таблицы другого модуля» и решение выносить `RT` первым — этих ограничений агент не предлагал.

### ADR-002: Какую СУБД использовать для данных и геометрии?

**Статус:** Принято

**Контекст:** Система хранит пользователей, сессии, метки, комментарии, жалобы и аудит, а также геоданные кампуса: контуры корпусов, этажи, аудитории и точки интереса. Требуются пространственные выборки: метки в видимой области карты, поиск «рядом со мной» с радиусами 100/300/1000 м (FR-07) и отображение планов этажей (FR-20). История меток должна храниться не менее семестра и фильтроваться по типу, времени и расстоянию (FR-13) за ≤ 1 с. Поиск локаций по названию — ≤ 500 мс (FR-06). Персональные данные должны размещаться на территории РФ (NFR-05), а связи между сущностями — оставаться целостными: жалоба ссылается ровно на метку или комментарий, действие модерации — на жалобу.

**Рассмотренные альтернативы:**
1. **PostgreSQL + PostGIS** — реляционная модель, ACID, `geometry`/`geography`, GiST-индексы, полнотекстовый поиск и `pg_trgm` в одном движке.
2. **MongoDB** с геоиндексами `2dsphere` — гибкая схема и быстрый старт, но слабее контроль целостности, сложнее полиморфные жалобы и аудит, а транзакции и JOIN-запросы менее удобны.
3. **SQLite + SpatiaLite** — минимальная инфраструктура, но плохая конкурентная запись и отсутствие горизонтального масштабирования под 1 000 сессий.
4. **PostgreSQL без PostGIS** (две колонки `lat`/`lon`) — проще деплой, но выборки по радиусу и полигонам пришлось бы реализовывать вручную и без пространственных индексов.

**Принятое решение:** Используем PostgreSQL 16 с расширениями PostGIS и `pg_trgm`. Геометрия хранится в SRID 4326; точки — `geography(Point, 4326)`, контуры корпусов — `geometry(Polygon, 4326)`. Пространственные ограничения обеспечиваются GiST-индексами, приватность профиля — `jsonb`, поиск по названиям — `pg_trgm`. Все изменения схемы проходят через миграции, аудит-лог модерации доступен только на запись и хранится ≥ 6 месяцев (NFR-05).

**Последствия:**
- **Упрощается:** целостность данных и каскадные правила, JOIN-запросы для лент и модерации, пространственные фильтры `bbox`/`near`, единая резервная копия и одна транзакционная граница.
- **Усложняется:** установка и обновление PostGIS, написание миграций, настройка индексов под конкретные запросы; `jsonb`-настройки приватности требуют валидации на уровне приложения.
- **Риски:** рост таблицы `MARKER` со временем — потребуется партиционирование по дате и архивирование; одна БД — единая точка отказа, поэтому нужны реплика, регулярные бэкапы и проверка RPO ≤ 5 мин / RTO ≤ 30 мин (NFR-03); сложные пространственные запросы могут нарушить p95 ≤ 500 мс (NFR-04) без `EXPLAIN`-контроля.

**Роль агента:** Агент предложил PostgreSQL, MongoDB и SQLite и сравнил их по удобству геопоиска. На вопрос о текстовом поиске он сначала рекомендовал MongoDB из-за «гибкой схемы», но после уточнения про FR-06 и целостность жалоб выбрал PostgreSQL. Мы самостоятельно добавили PostGIS, SRID 4326 и `pg_trgm`: агент предлагал хранить координаты двумя колонками `float` и искать по формуле гаверсинуса, что не дало бы пространственных индексов и усложнило бы FR-07 и FR-20.

### ADR-003: Как доставлять события в реальном времени?

**Статус:** Принято

**Контекст:** Новые метки должны появляться у других клиентов за ≤ 2 с, а после обрыва соединение восстанавливается за ≤ 3 с без дублей и потери событий (FR-12, Must). Комментарии в открытом треде и упоминания тоже доставляются в реальном времени: ≤ 2 с и ≤ 5 с соответственно (FR-15). Канал должен выдерживать ≥ 500 событий/с при 1 000 сессий (NFR-04) и работать на нестабильных мобильных сетях, где соединение рвётся при сворачивании приложения. При этом access-токен нельзя передавать в URL — он попадёт в логи прокси и историю.

**Рассмотренные альтернативы:**
1. **Короткий polling** (`GET /markers?since=...` раз в 2–5 с) — прост в реализации, но не гарантирует задержку ≤ 2 с, создаёт лишний трафик (NFR-02, ≤ 10 МБ/сутки) и нагрузку на API при 1 000 клиентах.
2. **Server-Sent Events** — односторонний канал с автоматическим переподключением, но нет клиентских команд подписки, сложнее адресная доставка в комнаты и согласование `seq` при `resume`.
3. **Готовый managed-сервис** (Firebase Cloud Messaging, Pusher, Ably) — быстрый старт, но внешний вендор, оплата за события, риск размещения данных вне РФ и невозможность хранить буфер событий рядом с БД.
4. **Собственный WebSocket-протокол** поверх `ws` или Socket.IO — полный контроль над форматом, комнатами и восстановлением, но требует своей реализации состояния и масштабирования.

**Принятое решение:** Используем WSS с собственным прикладным протоколом. Подключение двухшаговое: `POST /realtime/ticket` выдаёт короткоживущий тикет (60 с), который передаётся в URL вместо JWT. Клиент подписывается на комнаты `map:global`, `map:{building_id}`, `marker:{marker_id}` и `user:{user_id}`. Каждое событие получает монотонный `seq`; сервер хранит буфер последних 15 минут (≥ 10 000 событий). После реконнекта клиент отправляет `resume` с последним `seq`, получает пропущенные события пачкой, а при устаревшем `seq` — `resync_required` и перезагружает видимое окно через REST. Переподключение — экспоненциальное, с потолком 3 с и джиттером; heartbeat — `ping` каждые 20 с, разрыв после 45 с молчания.

**Последствия:**
- **Упрощается:** мгновенная доставка и адресность (комнаты вместо широковещательной рассылки), восстановление после мобильных обрывов, отсутствие токена в логах, тестируемость протокола через обычные текстовые сообщения.
- **Усложняется:** шлюз становится stateful — нужны sticky sessions или общий pub/sub при нескольких инстансах; появляется собственный формат сообщений и его версионирование; буфер событий требует памяти и политики вытеснения.
- **Риски:** при горизонтальном масштабировании возможны нарушение порядка `seq` и дубли между узлами; массовый реконнект после сбоя даст всплеск `resync`-запросов к БД; буфер в памяти теряется при рестарте — тогда все клиенты получают `resync_required`, что допустимо, но увеличивает нагрузку.

**Роль агента:** Агент сравнил polling, SSE и WebSocket и сначала предложил «Socket.IO из коробки», не рассматривая гарантии доставки. Мы попросили выполнить критерии FR-12 — отсутствие дублей и переподключение ≤ 3 с — после чего агент предложил монотонный `seq` и `resume` с буфером. Схему с одноразовым тикетом вместо токена в URL мы добавили сами: агент предлагал передавать JWT в query-параметре, что противоречило бы NFR-05. Также мы ограничили потолок задержки переподключения тремя секундами, чтобы он совпадал с критерием приёмки, а не с «разумными» 30 с агента.

### ADR-004: Как устроить аутентификацию и сессии?

**Статус:** Принято

**Контекст:** Вход выполняется по username и паролю, успешная сессия живёт ≥ 30 дней (FR-01). Пароль — 8–72 символа, 5 неверных попыток блокируют аккаунт на 15 минут, а смена пароля завершает все сессии, кроме текущей (FR-02). Пароли хранятся только в виде необратимых хешей, транспорт — TLS 1.2+ (NFR-05). Клиенты — мобильные приложения и веб, поэтому cookie-механика неудобна, а deep link на метку должен открываться уже авторизованным (FR-14). Одновременно WebSocket-шлюзу нужен способ аутентификации без передачи долгоживущего секрета в URL (см. ADR-003).

**Рассмотренные альтернативы:**
1. **Серверные cookie-сессии** — простой отзыв и понятная модель, но требуют CSRF-защиты, плохо ложатся на мобильные клиенты и WebView, а горизонтальное масштабирование требует общего хранилища сессий.
2. **Долгоживущий JWT без refresh** — stateless и прост, но токен нельзя отозвать до истечения, что нарушает FR-02 (смена пароля и блокировка должны действовать мгновенно).
3. **OAuth 2.0 / SSO вуза** — удобно для пользователей и безопаснее, но в MVP нет готового провайдера и согласований; кроме того, FR-01 прямо требует регистрацию по username и паролю.
4. **Гибрид: короткий JWT + непрозрачный refresh-токен в БД** — access-токен не требует запроса к БД на каждый вызов, а refresh-токен можно отозвать и ротировать.

**Принятое решение:** Пароли хешируются argon2id. Access-токен — JWT на 15 минут с полями `sub`, `role`, `sid`; refresh-токен — непрозрачная случайная строка на 30 дней, в таблице `SESSION` хранится только её хеш. При каждом `POST /auth/refresh` пара ротируется: старый refresh-токен отзывается, повторное использование отозванного токена завершает все сессии пользователя. Смена пароля отзывает все сессии, кроме текущей. Блокировка пользователя отзывает сессии немедленно. Для WebSocket выдаётся отдельный тикет на 60 с.

**Последствия:**
- **Упрощается:** горизонтальное масштабирование API (проверка JWT без обращения к БД), единая схема для веба и мобильных клиентов, мгновенная блокировка через `sid`/отзыв сессий, отсутствие CSRF-проблемы.
- **Усложняется:** клиент обязан реализовать очередь обновления токена и корректно обрабатывать параллельные 401; появляется таблица сессий с политикой очистки; смена пароля и блокировка требуют согласованного отзыва refresh-токенов и, при необходимости, access-токенов.
- **Риски:** кража access-токена даёт окно до 15 минут; ротация refresh-токенов на нестабильной сети может ложно срабатывать как повторное использование и разлогинивать пользователя — нужен grace-период; таблица `SESSION` растёт, требуется очистка истёкших записей; при нескольких инстансах проверка отзыва access-токена потребует общего кэша.

**Роль агента:** Агент предложил два крайних варианта — cookie-сессии и «просто JWT на 7 дней» — и не учёл требования FR-02 к отзыву сессий. Мы показали критерии приёмки про смену пароля и блокировку, после чего агент рекомендовал гибридную схему. Мы самостоятельно уменьшили TTL access-токена до 15 минут, выбрали argon2id вместо предложенного агентом bcrypt и добавили отдельный WebSocket-тикет, чтобы не дублировать refresh-токен в клиентском хранилище сверх необходимого.

### ADR-005: Какой картографический сервис использовать?

**Статус:** Принято

**Контекст:** Карта — центральный элемент продукта. Нужны две подложки (схема и спутник), кластеризация меток и первичная отрисовка ≤ 2 с при 4G (FR-05, Must); поиск корпуса или аудитории с автодополнением после 3 символов и ответом ≤ 500 мс (FR-06); планы этажей с номерами аудиторий и переключением этажа ≤ 1 с (FR-20, Must). Аудитория — студенты вузов РФ, бюджет MVP близок к нулю, а персональные данные должны размещаться в РФ (NFR-05). Дополнительно нужна возможность не зависеть от платного API и при росте развернуть тайловый сервер самостоятельно. Мобильное приложение обязано укладываться в холодный старт ≤ 3 с, 50 fps при 500 метках и память ≤ 300 МБ (NFR-01, NFR-02).

**Рассмотренные альтернативы:**
1. **OpenStreetMap + Leaflet** — свободные растровые тайлы и открытая JS-библиотека без API-ключей и лицензионных платежей; можно self-host тайлы и подключить плагины кластеризации; но при росте нужен свой тайловый сервер, качество покрытия в РФ неравномерно, а у Nominatim есть лимиты.
2. **MapLibre GL + OSM/векторные тайлы** — открытый стек и векторная отрисовка, но сложнее инфраструктура тайлов и стилей, выше порог входа для команды MVP.
3. **Яндекс.Карты JS API** — привычное покрытие РФ, геокодер и поиск, кластеризация, бесплатный тариф для некоммерческого проекта с лимитами; но зависимость от вендора, платные лимиты и WebView на мобильных.
4. **2GIS API** — качественные данные по РФ, но платный доступ и отсутствие инструментов для собственных планов этажей.
5. **Mapbox** — гибкий платный сервис; **MazeMap / Mappedin** — сильная indoor-навигация, но дорогие enterprise-контракты и зарубежный вендор.

**Принятое решение:** Используем OpenStreetMap как источник тайлов и Leaflet как клиентскую библиотеку карты — на вебе и внутри WebView на мобильных. Это заменяет предварительный выбор Яндекс.Карт из `lab1.md`. Собственные геоданные — контуры корпусов, этажи, аудитории и POI — храним в PostGIS и отдаём через `/buildings`, `/floors`, `/rooms`, `/pois` с `ETag`-кэшированием. Кластеризация — `leaflet.markercluster`; вторая подложка — свободный спутниковый слой Sentinel-2 cloudless (EOX) с атрибуцией, при ограничениях покрытия заменяется собственным растровым тайлсетом. Этажные планы — отдельный слой: изображение или SVG из S3 (`plan_url`) накладывается поверх контура здания, аудитории позиционируются по координатам и находятся через общий поиск. Для геокодинга используем Nominatim с обязательной атрибуцией; поиск по объектам кампуса выполняем по собственной таблице, не отправляя запросы во внешний сервис. На старте — публичный тайловый сервер OSM с соблюдением usage policy; при росте трафика переносим тайлы на собственный сервер (например, TileServer GL) без изменения клиентского кода.

**Последствия:**
- **Упрощается:** отсутствие платежей и API-ключей, открытые стандарты, единый стек карты для веба и мобильных, возможность self-host, контроль над геоданными и этажными планами, плагины Leaflet для кластеризации и слоёв.
- **Усложняется:** поддержка тайлового сервера и канала трафика, настройка Nominatim и соблюдение его политики, самостоятельная поддержка поискового индекса, производительность WebView на слабых устройствах, кэширование и инвалидация геоданных.
- **Риски:** лимиты публичного тайлового сервера OSM и необходимость собственной инфраструктуры при росте; неравномерное покрытие и качество данных OSM в отдельных районах; Nominatim может ограничить частоту запросов — нужен fallback на локальный поиск; WebView может не уложиться в 50 fps и лимит памяти (NFR-01, NFR-02); indoor-маршруты (FR-08 — Won't) не закрываются ни OSM, ни Leaflet.

**Роль агента:** Агент изначально рекомендовал Яндекс.Карты или Mapbox и оценивал OSM как «бесплатно, но сложно». Мы попросили сравнить совокупную стоимость владения и возможность полностью отказаться от платных сервисов; после этого агент подтвердил, что OSM + Leaflet — самый дешёвый и открытый вариант, но предупредил о лимитах публичного тайлового сервера и Nominatim. Мы самостоятельно выбрали Leaflet вместо MapLibre из-за простоты MVP, добавили self-host тайлов как путь роста и оставили собственный слой этажных планов, так как ни один из вариантов не закрывает FR-20 из коробки.
