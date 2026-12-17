# @campus-map/shared

Единый источник общих соглашений, DTO, интерфейсов и протоколов Campus Map.
Пакет не содержит бизнес-логики бэкенда и UI-кода; единственные исполняемые функции — чистые хелперы контракта (сборка имён комнат, маршрутов, проверка ошибок и пароля).

## Импорт

```ts
import type {
  ApiEndpoints,
  ApiRouteKey,
  CreateMarkerCommand,
  MarkerDto,
  ProblemDetails,
} from '@campus-map/shared';

import {
  API_BASE_URL,
  ERROR_HTTP_STATUS,
  MARKER_TYPE_RULES,
  REALTIME_CLOSE_CODES,
  ROOMS,
  ROUTES,
  getPasswordIssues,
  isValidUsername,
  isProblemDetails,
} from '@campus-map/shared';
```

### Типизированный HTTP-клиент

`ApiEndpoints` связывает метод и путь с типами запроса/ответа:

```ts
import type { ApiRequest, ApiResponse } from '@campus-map/shared';
import { ROUTES } from '@campus-map/shared';

type CreateMarkerBody = ApiRequest<'POST /markers'>;   // CreateMarkerCommand
type CreatedMarker = ApiResponse<'POST /markers'>;     // MarkerDto

const url = `${API_BASE_URL}${ROUTES.markers.create}`;
```

### Realtime

```ts
import {
  ROOMS,
  REALTIME_POLICY,
  type ClientRealtimeMessage,
  type ServerRealtimeMessage,
} from '@campus-map/shared';

const subscribe: ClientRealtimeMessage = {
  op: 'subscribe',
  rooms: [ROOMS.global, ROOMS.marker('0190f3c2-7a1e-7c3b-9d40-2f6a8b1c5e70')],
};

const backoffMs = REALTIME_POLICY.reconnectBackoffMs; // [500, 1000, 2000, 3000]
```

### Ошибки

```ts
import { CONTENT_TYPE_PROBLEM, ERROR_HTTP_STATUS, isProblemDetails } from '@campus-map/shared';

const status = ERROR_HTTP_STATUS.VALIDATION_ERROR; // 422
// Ответ с ошибкой имеет Content-Type: application/problem+json
```

### Адреса API и локальный HTTP/LAN-режим

Для локального PoC и тестирования без домена и HTTPS пакет по умолчанию отдаёт HTTP/WS-адреса:

```ts
import {
  API_BASE_URL,            // 'http://localhost:3000/api/v1'
  REALTIME_URL,            // 'ws://localhost:3000/ws'
  buildApiBaseUrl,
  buildRealtimeUrl,
  PRODUCTION_API_BASE_URL, // 'https://api.campus-map.ru/api/v1'
} from '@campus-map/shared';

// Клиент на другом устройстве в той же LAN:
buildApiBaseUrl({ host: '192.168.1.42', port: 3000 }); // 'http://192.168.1.42:3000/api/v1'
buildRealtimeUrl({ host: '192.168.1.42', port: 3000 }); // 'ws://192.168.1.42:3000/ws'

// При переходе на HTTPS тот же хелпер вернёт wss://
buildRealtimeUrl({ protocol: 'https', host: 'api.example.test', port: 443 }); // 'wss://api.example.test/ws'
```

`API_CONVENTIONS.transport` фиксирует: production требует HTTPS/TLS 1.2+, локальный PoC работает по HTTP/WS на localhost или LAN IP.

## Границы ответственности

- **Контракт API:** `src/contracts/*`, `src/dto/*`, `src/base.ts`, `src/enums.ts`.
- **Realtime-протокол:** `src/realtime/*`.
- **Интерфейсы модулей бэкенда:** `src/services/index.ts`.
- **Общие правила валидации:** `src/contracts/limits.ts`, `src/contracts/markers.ts`, `src/rules/credentials.ts`.

Пакет собирается через `tsup` в `dist/`:

```bash
npm run build -w @campus-map/shared
npm run typecheck -w @campus-map/shared
npm test -w @campus-map/shared
```
