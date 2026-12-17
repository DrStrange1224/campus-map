import { describe, expect, it } from 'vitest';
import { apiError } from './api/errors';
import {
  createTranslator,
  describeApiError,
  isTranslationKey,
  translate,
  TRANSLATIONS,
} from './i18n';

describe('i18n', () => {
  it('словари ru и en симметричны и непусты', () => {
    const ruKeys = Object.keys(TRANSLATIONS.ru).sort();
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    expect(ruKeys.length).toBeGreaterThan(100);
    expect(enKeys).toEqual(ruKeys);
    for (const key of ruKeys) {
      expect(TRANSLATIONS.ru[key as keyof typeof TRANSLATIONS.ru].trim().length).toBeGreaterThan(0);
      expect(TRANSLATIONS.en[key as keyof typeof TRANSLATIONS.en].trim().length).toBeGreaterThan(0);
    }
  });

  it('подставляет параметры и переключает язык без перезапуска', () => {
    expect(translate('ru', 'map.nearbySubtitle', { count: 5, radius: 300 })).toBe(
      '5 меток в радиусе 300',
    );
    expect(translate('en', 'map.nearbySubtitle', { count: 5, radius: 300 })).toBe(
      '5 markers within 300',
    );
    const tRu = createTranslator('ru');
    const tEn = createTranslator('en');
    expect(tRu('common.back')).toBe('Назад');
    expect(tEn('common.back')).toBe('Back');
  });

  it('isTranslationKey проверяет ключи словаря', () => {
    expect(isTranslationKey('common.back')).toBe(true);
    expect(isTranslationKey('error.TOKEN_INVALID')).toBe(true);
    expect(isTranslationKey('nope.key')).toBe(false);
  });

  it('describeApiError переводит код ошибки API', () => {
    const tRu = createTranslator('ru');
    const tEn = createTranslator('en');
    const err = apiError('TOKEN_INVALID');
    expect(describeApiError(err, tRu)).toBe(tRu('error.TOKEN_INVALID'));
    expect(describeApiError(err, tEn)).toBe(tEn('error.TOKEN_INVALID'));
    expect(describeApiError(new Error('boom'), tRu)).toBe('boom');
    expect(describeApiError('unknown', tRu)).toBe(tRu('error.INTERNAL_ERROR'));
  });

  it('содержит переводы для всех ключей ошибок API', () => {
    const codes = [
      'BAD_REQUEST',
      'INVALID_CREDENTIALS',
      'TOKEN_EXPIRED',
      'TOKEN_INVALID',
      'REFRESH_TOKEN_INVALID',
      'FORBIDDEN_ROLE',
      'USER_BLOCKED',
      'MARKER_NOT_FOUND',
      'COMMENT_NOT_FOUND',
      'USERNAME_TAKEN',
      'ALREADY_REPORTED',
      'MARKER_EXPIRED',
      'VALIDATION_ERROR',
      'WEAK_PASSWORD',
      'TYPE_IMMUTABLE',
      'PARENT_MARKER_MISMATCH',
      'PHOTO_NOT_UPLOADED',
      'ACCOUNT_LOCKED',
      'CAPTCHA_REQUIRED',
      'RATE_LIMITED',
      'INTERNAL_ERROR',
    ];
    for (const code of codes) {
      expect(isTranslationKey(`error.${code}`)).toBe(true);
    }
  });
});
