# Структурная схема MVP (верхний уровень)

```mermaid
flowchart TB
    U["Пользователи<br/>студент · модератор"]

    subgraph CL["Клиентская подсистема<br/>iOS · Android · Web"]
        direction LR
        MAP["Карта кампуса<br/>корпуса · этажи · аудитории · POI"]
        MARK["Метки<br/>описание · фото · 4 типа"]
        THREAD["Тред комментариев"]
        FILTER["Фильтры и поиск<br/>тип · время · локация"]
        AUTH["Вход и доступ<br/>username + password"]
        MODUI["Модерация<br/>жалобы · скрытие · блокировка"]
    end

    GW["API-шлюз"]

    subgraph BE["Серверная подсистема"]
        direction LR
        ACC["Аккаунты и сессии"]
        GEODATA["Геоданные кампуса<br/>и поиск"]
        CONTENT["Метки и комментарии"]
        MOD["Модерация"]
        RT["WebSocket-сервер"]
    end

    subgraph ST["Хранилища"]
        direction LR
        PG[("PostgreSQL<br/>+ PostGIS")]
        FILES[("Фото и планы<br/>этажей")]
    end

    YMAPS["Яндекс.Карты<br/>JS API"]

    U --> CL
    CL -->|"HTTPS REST"| GW
    CL <-->|"WSS"| RT
    GW --> BE
    BE --> ST
    MAP -.->|"тайлы, геокодер"| YMAPS
```

## Технологический стек

- **Язык:** TypeScript на клиенте и сервере, SQL для работы с БД.
- **Клиент:** React Native для iOS/Android, React для веба.
- **Бэкенд:** Node.js + NestJS, REST API.
- **Realtime:** WebSocket.
- **Карта:** Яндекс.Карты JS API (на мобильных — через WebView) и собственный слой этажных планов.
- **Данные:** PostgreSQL + PostGIS, полнотекстовый поиск средствами PostgreSQL.
- **Файлы:** S3-совместимое хранилище для фото и планов этажей.
