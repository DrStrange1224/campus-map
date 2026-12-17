import { describe, expect, it } from 'vitest';
import {
  API_ERROR_CODES,
  ERROR_HTTP_STATUS,
  MARKER_TYPES,
  MARKER_TYPE_RULES,
  REALTIME_CLOSE_CODES,
  REALTIME_EVENT_TYPES,
  REALTIME_POLICY,
  ROOMS,
  ROUTES,
  getPasswordIssues,
  isApiErrorCode,
  isProblemDetails,
  isValidPassword,
  isValidUsername,
  normalizeUsername,
} from '../index';

describe('контракт ошибок', () => {
  it('каждому коду ошибки назначен HTTP-статус', () => {
    for (const code of API_ERROR_CODES) {
      expect(ERROR_HTTP_STATUS[code]).toBeGreaterThanOrEqual(400);
      expect(ERROR_HTTP_STATUS[code]).toBeLessThan(600);
    }
    expect(isApiErrorCode('VALIDATION_ERROR')).toBe(true);
    expect(isApiErrorCode('UNKNOWN')).toBe(false);
  });

  it('распознаёт ProblemDetails', () => {
    expect(
      isProblemDetails({
        type: 'https://api.campus-map.ru/problems/validation-error',
        title: 'Ошибка валидации',
        status: 422,
        code: 'VALIDATION_ERROR',
        request_id: 'req_1',
        fields: [{ field: 'text', code: 'REQUIRED', message: 'Укажите текст' }],
      }),
    ).toBe(true);
  });
});

describe('правила меток', () => {
  it('для каждого типа метки заданы обязательные поля', () => {
    for (const type of MARKER_TYPES) {
      expect(MARKER_TYPE_RULES[type]).toBeDefined();
    }
    expect(MARKER_TYPE_RULES.event.requiredFields).toContain('event_starts_at');
    expect(MARKER_TYPE_RULES.question.requiredFields).toContain('question_deadline');
    expect(MARKER_TYPE_RULES.incident.requiredFields).toContain('incident_is_dangerous');
    expect(MARKER_TYPE_RULES.announcement.requiredFields).toHaveLength(0);
  });
});

describe('realtime-контракт', () => {
  it('строит комнаты по соглашению', () => {
    expect(ROOMS.global).toBe('map:global');
    expect(ROOMS.map('building-1')).toBe('map:building-1');
    expect(ROOMS.marker('marker-1')).toBe('marker:marker-1');
    expect(ROOMS.user('user-1')).toBe('user:user-1');
  });

  it('включает все типы событий и коды закрытия', () => {
    expect(REALTIME_EVENT_TYPES).toContain('marker.created');
    expect(REALTIME_EVENT_TYPES).toContain('resync_required');
    expect(REALTIME_CLOSE_CODES).toEqual({
      invalidTicket: 4401,
      forbiddenRoom: 4403,
      heartbeatTimeout: 4408,
      connectionLimit: 4429,
    });
    expect(REALTIME_POLICY.reconnectBackoffMs.at(-1)).toBe(3000);
  });
});

describe('маршруты API', () => {
  it('содержит пути из контракта', () => {
    expect(ROUTES.auth.register).toBe('/auth/register');
    expect(ROUTES.users.changePassword).toBe('/users/me/password');
    expect(ROUTES.markers.byId('m1')).toBe('/markers/m1');
    expect(ROUTES.markers.likes('m1')).toBe('/markers/m1/likes');
    expect(ROUTES.markers.comments('m1')).toBe('/markers/m1/comments');
    expect(ROUTES.comments.replies('c1')).toBe('/comments/c1/replies');
    expect(ROUTES.realtime.ticket).toBe('/realtime/ticket');
  });
});

describe('политика учётных данных', () => {
  it('нормализует и валидирует username', () => {
    expect(normalizeUsername('Ivan_P')).toBe('ivan_p');
    expect(isValidUsername('ivan_p')).toBe(true);
    expect(isValidUsername('ab')).toBe(false);
    expect(isValidUsername('ivan p')).toBe(false);
  });

  it('проверяет сложность пароля', () => {
    expect(getPasswordIssues('short', 'ivan_p')).toContain('TOO_SHORT');
    expect(getPasswordIssues('ivan_p', 'ivan_p')).toContain('EQUALS_USERNAME');
    expect(isValidPassword('strong-pass', 'ivan_p')).toBe(true);
    expect(isValidPassword('a'.repeat(73), 'ivan_p')).toBe(false);
  });
});
