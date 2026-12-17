import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { OPENAPI_PATH } from '@campus-map/shared';
import {
  buildOpenApiDocument,
  openApiOperationKeys,
} from '../src/openapi/openapi.document';

type Doc = {
  openapi: string;
  paths: Record<string, Record<string, unknown>>;
  components: { schemas: Record<string, unknown> };
};

const PUBLIC_OPERATIONS = new Set([
  'POST /auth/register',
  'POST /auth/login',
  'POST /auth/refresh',
  'PUT /uploads/local/{token}',
  'GET /uploads/files/{token}',
  'GET /openapi.json',
]);

describe('OpenAPI 3.1', () => {
  const doc = buildOpenApiDocument() as unknown as Doc;

  it('публикует версию 3.1 и полный набор операций', () => {
    expect(doc.openapi).toBe('3.1.0');
    expect(OPENAPI_PATH).toBe('/api/v1/openapi.json');
    const operations = new Set(openApiOperationKeys());
    const expected = [
      'POST /auth/register',
      'POST /auth/login',
      'POST /auth/refresh',
      'POST /auth/logout',
      'POST /users/me/password',
      'GET /users/me',
      'PATCH /users/me',
      'GET /users/{id}',
      'PATCH /users/{id}/role',
      'GET /buildings',
      'GET /buildings/{id}',
      'GET /buildings/{id}/floors',
      'GET /floors/{id}/rooms',
      'GET /pois',
      'GET /search',
      'POST /uploads/presign',
      'PUT /uploads/local/{token}',
      'GET /uploads/files/{token}',
      'GET /markers',
      'POST /markers',
      'GET /markers/{id}',
      'PATCH /markers/{id}',
      'DELETE /markers/{id}',
      'POST /markers/{id}/likes',
      'DELETE /markers/{id}/likes',
      'POST /markers/{id}/resolve',
      'GET /markers/{id}/comments',
      'POST /markers/{id}/comments',
      'GET /comments/{id}',
      'GET /comments/{id}/replies',
      'DELETE /comments/{id}',
      'GET /notifications',
      'POST /notifications/{id}/read',
      'POST /notifications/read-all',
      'POST /reports',
      'GET /moderation/queue',
      'GET /moderation/reports/{id}',
      'POST /moderation/actions',
      'GET /moderation/actions',
      'POST /realtime/ticket',
      'GET /openapi.json',
    ];
    expect([...operations].sort()).toEqual(expected.sort());
    for (const key of expected) {
      const [method, path] = key.split(' ') as [string, string];
      expect(doc.paths[path]?.[method.toLowerCase()]).toBeTruthy();
    }
  });

  it('защищает все изменяющие и приватные операции bearer-схемой', () => {
    let publicCount = 0;
    for (const [path, methods] of Object.entries(doc.paths)) {
      for (const [method, rawOperation] of Object.entries(methods)) {
        const operation = rawOperation as { security?: unknown[] };
        const key = `${method.toUpperCase()} ${path}`;
        if (PUBLIC_OPERATIONS.has(key)) {
          publicCount += 1;
          expect(operation.security).toEqual([]);
        } else {
          expect(operation.security).toEqual([{ bearerAuth: [] }]);
        }
      }
    }
    expect(publicCount).toBe(PUBLIC_OPERATIONS.size);
    expect(doc.components.schemas.ProblemDetails).toBeTruthy();
  });

  it('все ссылки $ref указывают на определённые схемы и параметры', () => {
    const refs = new Set<string>();
    const visit = (value: unknown): void => {
      if (Array.isArray(value)) {
        for (const item of value) visit(item);
      } else if (typeof value === 'object' && value !== null) {
        const record = value as Record<string, unknown>;
        if (typeof record.$ref === 'string') refs.add(record.$ref);
        for (const nested of Object.values(record)) visit(nested);
      }
    };
    visit(doc);
    for (const ref of refs) {
      expect(ref.startsWith('#/components/schemas/')).toBe(true);
      const name = ref.slice('#/components/schemas/'.length);
      expect(doc.components.schemas[name], `missing schema ${name}`).toBeTruthy();
    }
  });

  it('описывает WebSocket-протокол и лимиты', () => {
    const extended = buildOpenApiDocument() as Record<string, unknown>;
    expect(extended['x-websocket']).toMatchObject({
      path: '/ws',
      ticketEndpoint: 'POST /api/v1/realtime/ticket',
      ticketTtlSeconds: 60,
      closeCodes: {
        invalidTicket: 4401,
        forbiddenRoom: 4403,
        heartbeatTimeout: 4408,
        tooManyConnections: 4429,
      },
    });
    expect(extended['x-rate-limits']).toMatchObject({
      writesPerMinutePerUser: 30,
      readsPerMinutePerUser: 300,
    });
  });
});
