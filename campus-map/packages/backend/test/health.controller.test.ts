import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import type { DatabaseService } from '../src/database/database.service';
import { HealthController } from '../src/modules/health/health.controller';

function createResponse() {
  const status = vi.fn();
  return { response: { status } as unknown as Response, status };
}

describe('HealthController readiness', () => {
  it('возвращает 200, когда БД доступна', async () => {
    const database = { isHealthy: vi.fn().mockResolvedValue(true) } as unknown as DatabaseService;
    const controller = new HealthController(database);
    const { response, status } = createResponse();

    const body = await controller.ready(response);

    expect(status).toHaveBeenCalledWith(200);
    expect(body).toMatchObject({ status: 'ok', checks: { database: 'up' } });
  });

  it('возвращает 503, когда БД недоступна', async () => {
    const database = { isHealthy: vi.fn().mockResolvedValue(false) } as unknown as DatabaseService;
    const controller = new HealthController(database);
    const { response, status } = createResponse();

    const body = await controller.ready(response);

    expect(status).toHaveBeenCalledWith(503);
    expect(body).toMatchObject({ status: 'error', checks: { database: 'down' } });
  });
});
