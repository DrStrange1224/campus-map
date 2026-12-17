// @vitest-environment jsdom
import type { AuthResult } from '@campus-map/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_FILTERS, emptyDraft } from '../types';
import {
  clearDraft,
  loadAuth,
  loadDraft,
  loadFilters,
  loadLang,
  loadJson,
  saveAuth,
  saveDraft,
  saveFilters,
  saveJson,
  saveLang,
} from './storage';

beforeEach(() => {
  localStorage.clear();
});

describe('storage: базовые операции', () => {
  it('loadJson/saveJson используют префикс и удаляют null', () => {
    saveJson('demo', { a: 1 });
    expect(localStorage.getItem('campus-map:demo')).toBe('{"a":1}');
    expect(loadJson<{ a: number }>('demo')).toEqual({ a: 1 });
    saveJson('demo', null);
    expect(localStorage.getItem('campus-map:demo')).toBeNull();
    expect(loadJson('demo')).toBeNull();
  });

  it('loadJson возвращает null для битого JSON', () => {
    localStorage.setItem('campus-map:broken', '{oops');
    expect(loadJson('broken')).toBeNull();
  });
});

describe('storage: язык', () => {
  it('по умолчанию ru, сохраняет en и обратно', () => {
    expect(loadLang()).toBe('ru');
    saveLang('en');
    expect(loadLang()).toBe('en');
    saveLang('ru');
    expect(loadLang()).toBe('ru');
  });

  it('игнорирует неизвестное значение языка', () => {
    localStorage.setItem('campus-map:lang', JSON.stringify('de'));
    expect(loadLang()).toBe('ru');
  });
});

describe('storage: фильтры', () => {
  it('без сохранённых данных возвращает значения по умолчанию', () => {
    expect(loadFilters()).toEqual(DEFAULT_FILTERS);
  });

  it('сохраняет и восстанавливает фильтры', () => {
    const filters = {
      types: { event: false, question: true, incident: false, announcement: true },
      time: '6h' as const,
      radius: 1000 as const,
      sort: 'top' as const,
      includeExpired: true,
    };
    saveFilters(filters);
    expect(loadFilters()).toEqual(filters);
  });

  it('очищает некорректные поля и дополняет недостающие', () => {
    localStorage.setItem(
      'campus-map:filters',
      JSON.stringify({
        types: { event: false, question: 'yes', incident: true },
        time: '42h',
        radius: 777,
        sort: 'random',
        includeExpired: 'nope',
      }),
    );
    expect(loadFilters()).toEqual({
      types: { event: false, question: true, incident: true, announcement: true },
      time: 'all',
      radius: 300,
      sort: 'recent',
      includeExpired: false,
    });
  });
});

describe('storage: черновик метки', () => {
  it('сохраняет черновик без локальных превью и восстанавливает его', () => {
    const draft = {
      ...emptyDraft(),
      type: 'question' as const,
      text: 'Где аудитория 305?',
      location: { lat: 55.93, lon: 37.79 },
      deadline: '2030-01-01T10:00',
      photos: [{ storage_key: 'marker_photo/a.jpg', preview: 'blob:local' }],
    };
    saveDraft(draft);
    expect(loadDraft()).toEqual({
      type: 'question',
      text: 'Где аудитория 305?',
      location: { lat: 55.93, lon: 37.79 },
      eventAt: '',
      deadline: '2030-01-01T10:00',
      dangerous: null,
      photos: [{ storage_key: 'marker_photo/a.jpg' }],
      errors: {},
    });
  });

  it('clearDraft удаляет черновик, битые данные игнорируются', () => {
    saveDraft({ ...emptyDraft(), text: 'hello' });
    clearDraft();
    expect(loadDraft()).toEqual(emptyDraft());

    localStorage.setItem(
      'campus-map:draft',
      JSON.stringify({
        type: 'unknown',
        text: 42,
        location: { lat: 'x', lon: 37 },
        photos: [{ storage_key: 'ok' }, { nope: true }],
        dangerous: 'yes',
      }),
    );
    const draft = loadDraft();
    expect(draft.type).toBeNull();
    expect(draft.text).toBe('');
    expect(draft.location).toBeNull();
    expect(draft.dangerous).toBeNull();
    expect(draft.photos).toEqual([{ storage_key: 'ok' }]);
  });
});

describe('storage: сессия', () => {
  const auth: AuthResult = {
    user: {
      id: 'u1',
      username: 'ivan_p',
      display_name: 'Иван Петров',
      avatar_url: null,
      role: 'student',
      is_official: false,
      faculty: null,
      course: null,
      privacy_settings: { show_faculty: false, show_course: false, show_activity: false },
      created_at: '2026-01-01T00:00:00.000Z',
    },
    access_token: 'access',
    token_type: 'Bearer',
    expires_in: 900,
    refresh_token: 'refresh',
  };

  it('сохраняет и загружает валидную сессию', () => {
    saveAuth(auth);
    expect(loadAuth()).toEqual(auth);
  });

  it('отклоняет повреждённую сессию', () => {
    localStorage.setItem('campus-map:auth', JSON.stringify({ user: { id: 'u1' } }));
    expect(loadAuth()).toBeNull();
    saveAuth(auth);
    saveAuth(null);
    expect(loadAuth()).toBeNull();
  });
});
