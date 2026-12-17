import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import type { ArgumentsHost } from '@nestjs/common';
import { AppException } from '../src/common/http/app-exception';
import { ProblemDetailsFilter } from '../src/common/http/problem-details.filter';
import { ZodValidationPipe, zodIssuesToFields } from '../src/common/http/zod-validation.pipe';
import { RequestContextService } from '../src/common/request-context/request-context.service';
import { z } from 'zod';

function createHost() {
  const json = vi.fn();
  const type = vi.fn(() => response);
  const status = vi.fn(() => response);
  const setHeader = vi.fn();
  const response = { json, type, status, setHeader, headersSent: false };
  const request = {
    protocol: 'http',
    headers: { host: '192.168.1.42:3000' },
  };
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;
  return { host, response, json, type, status, setHeader };
}

describe('ProblemDetailsFilter', () => {
  it('сериализует AppException в RFC 7807', () => {
    const context = new RequestContextService();
    const filter = new ProblemDetailsFilter(context);
    const { host, type, status, json, setHeader } = createHost();

    context.run(
      { request_id: 'req_test', ip: '127.0.0.1', user_agent: 'vitest' },
      () => {
        filter.catch(
          AppException.validation([
            { field: 'event_starts_at', code: 'REQUIRED', message: 'Укажите дату' },
          ]),
          host,
        );
      },
    );

    expect(status).toHaveBeenCalledWith(422);
    expect(type).toHaveBeenCalledWith('application/problem+json');
    expect(setHeader).toHaveBeenCalledWith('X-Request-Id', 'req_test');
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'http://192.168.1.42:3000/problems/validation-error',
        code: 'VALIDATION_ERROR',
        status: 422,
        request_id: 'req_test',
        fields: [
          { field: 'event_starts_at', code: 'REQUIRED', message: 'Укажите дату' },
        ],
      }),
    );
  });

  it('выставляет Retry-After для 429/423', () => {
    const context = new RequestContextService();
    const filter = new ProblemDetailsFilter(context);
    const { host, setHeader } = createHost();

    context.run(
      { request_id: 'req_limited', ip: '127.0.0.1', user_agent: 'vitest' },
      () => {
        filter.catch(
          new AppException('ACCOUNT_LOCKED', { retryAfterSeconds: 900 }),
          host,
        );
      },
    );

    expect(setHeader).toHaveBeenCalledWith('Retry-After', '900');
  });

  it('неизвестное исключение превращает в 500 INTERNAL_ERROR', () => {
    const context = new RequestContextService();
    const filter = new ProblemDetailsFilter(context);
    const { host, status, json } = createHost();

    context.run(
      { request_id: 'req_boom', ip: '127.0.0.1', user_agent: 'vitest' },
      () => {
        filter.catch(new Error('boom'), host);
      },
    );

    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'INTERNAL_ERROR',
        request_id: 'req_boom',
      }),
    );
  });
});

describe('ZodValidationPipe', () => {
  it('возвращает разобранные данные для валидного входа', () => {
    const schema = z.object({ limit: z.coerce.number().int().min(1).max(100) });
    const pipe = new ZodValidationPipe(schema);
    expect(pipe.transform({ limit: '20' })).toEqual({ limit: 20 });
  });

  it('бросает 422 VALIDATION_ERROR с описанием полей', () => {
    const schema = z.object({ username: z.string().min(3) });
    const pipe = new ZodValidationPipe(schema);

    try {
      pipe.transform({ username: 'ab' });
      expect.unreachable('должно было бросить AppException');
    } catch (error) {
      expect(error).toBeInstanceOf(AppException);
      const exception = error as AppException;
      expect(exception.code).toBe('VALIDATION_ERROR');
      expect(exception.getStatus()).toBe(422);
      expect(exception.fields?.[0]?.field).toBe('username');
    }
  });

  it('строит путь поля из вложенных issues', () => {
    expect(
      zodIssuesToFields([{ code: 'invalid_type', path: ['body', 'nested', 0], message: 'bad' }]),
    ).toEqual([{ field: 'body.nested.0', code: 'INVALID_TYPE', message: 'bad' }]);
  });
});
