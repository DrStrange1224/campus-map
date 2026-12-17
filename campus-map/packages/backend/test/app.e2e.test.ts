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
      .set('Host', '192.168.1.42:3000')
      .set('X-Request-Id', 'req_missing_route')
      .expect(404);
    expect(response.headers['content-type']).toContain('application/problem+json');
    expect(response.headers['x-request-id']).toBe('req_missing_route');
    expect(response.body).toMatchObject({
      type: 'http://192.168.1.42:3000/problems/marker-not-found',
      status: 404,
      request_id: 'req_missing_route',
    });
    expect(typeof response.body.code).toBe('string');
  });

  it('POST /api/v1/auth/register возвращает 422 WEAK_PASSWORD для слабого пароля', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ username: 'student', password: 'short' })
      .expect(422);
    expect(response.headers['content-type']).toContain('application/problem+json');
    expect(response.body).toMatchObject({
      code: 'WEAK_PASSWORD',
      status: 422,
    });
  });

  it('POST /api/v1/auth/register возвращает 422 VALIDATION_ERROR с полями', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ username: 'A', password: 'strong-password' })
      .expect(422);
    expect(response.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      status: 422,
    });
    expect(response.body.fields[0].field).toBe('username');
  });

  it('защищённый маршрут без токена возвращает 401 TOKEN_INVALID', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/users/me/password')
      .send({ current_password: 'old-password', new_password: 'new-password' })
      .expect(401);
    expect(response.body).toMatchObject({
      code: 'TOKEN_INVALID',
      status: 401,
    });
  });

  it('GET /api/v1/openapi.json доступен без токена и описывает API', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/openapi.json')
      .expect(200);
    expect(response.body.openapi).toBe('3.1.0');
    expect(response.body.paths['/markers']).toBeTruthy();
    expect(response.body.components.securitySchemes.bearerAuth).toMatchObject({
      type: 'http',
      scheme: 'bearer',
    });
    expect(response.headers['x-request-id']).toMatch(/^req_/);
  });

  it('разрешает LAN-origin по HTTP и отдаёт служебные заголовки через CORS', async () => {
    const response = await request(app.getHttpServer())
      .get('/health')
      .set('Origin', 'http://192.168.1.42:5173')
      .expect(200);
    expect(response.headers['access-control-allow-origin']).toBe('*');
    expect(response.headers['access-control-expose-headers']).toContain('X-Request-Id');
  });
});
