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
