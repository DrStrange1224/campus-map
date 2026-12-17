import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

describe('HTTP foundation', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health доступен вне префикса /api/v1', async () => {
    const response = await request(app.getHttpServer()).get('/health').expect(200);
    expect(response.body).toMatchObject({
      status: 'ok',
      service: 'campus-map-backend',
    });
    expect(response.headers['x-request-id']).toMatch(/^req_/);
  });

  it('принимает и возвращает X-Request-Id клиента', async () => {
    const response = await request(app.getHttpServer())
      .get('/health')
      .set('X-Request-Id', 'req_from_client')
      .expect(200);
    expect(response.headers['x-request-id']).toBe('req_from_client');
  });

  it('GET /metrics доступен вне префикса /api/v1', async () => {
    const response = await request(app.getHttpServer()).get('/metrics').expect(200);
    expect(response.headers['content-type']).toContain('text/plain');
    expect(response.text).toContain('campus_map_info');
  });

  it('неизвестный маршрут возвращает ProblemDetails с request_id', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/unknown-route')
      .set('X-Request-Id', 'req_missing_route')
      .expect(404);
    expect(response.headers['content-type']).toContain('application/problem+json');
    expect(response.headers['x-request-id']).toBe('req_missing_route');
    expect(response.body).toMatchObject({
      status: 404,
      request_id: 'req_missing_route',
    });
    expect(typeof response.body.type).toBe('string');
    expect(typeof response.body.code).toBe('string');
  });
});
