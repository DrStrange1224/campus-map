import { describe, expect, it } from 'vitest';
import {
  formatDateTime,
  initials,
  isoToLocalInput,
  localInputToIso,
  timeAgo,
} from './format';

describe('timeAgo', () => {
  const now = Date.parse('2026-12-17T12:00:00.000Z');

  it('локализует относительное время RU/EN', () => {
    const justNow = new Date(now - 20_000).toISOString();
    const minutes = new Date(now - 5 * 60_000).toISOString();
    const hours = new Date(now - 3 * 3_600_000).toISOString();
    const days = new Date(now - 2 * 86_400_000).toISOString();

    expect(timeAgo(justNow, 'ru', now)).toBe('только что');
    expect(timeAgo(justNow, 'en', now)).toBe('just now');
    expect(timeAgo(minutes, 'ru', now)).toBe('5 мин назад');
    expect(timeAgo(minutes, 'en', now)).toBe('5 min ago');
    expect(timeAgo(hours, 'ru', now)).toBe('3 ч назад');
    expect(timeAgo(hours, 'en', now)).toBe('3 h ago');
    expect(timeAgo(days, 'ru', now)).toBe('2 дн назад');
    expect(timeAgo(days, 'en', now)).toBe('2 d ago');
  });

  it('возвращает пустую строку для некорректной даты', () => {
    expect(timeAgo('not-a-date', 'ru', now)).toBe('');
  });
});

describe('formatDateTime', () => {
  it('возвращает прочерк для пустого значения', () => {
    expect(formatDateTime(null, 'ru')).toBe('—');
    expect(formatDateTime(undefined, 'en')).toBe('—');
  });

  it('возвращает исходную строку для некорректной даты', () => {
    expect(formatDateTime('bad-date', 'ru')).toBe('bad-date');
  });

  it('форматирует валидную дату без исключений', () => {
    const ru = formatDateTime('2026-11-20T19:00:00.000Z', 'ru');
    const en = formatDateTime('2026-11-20T19:00:00.000Z', 'en');
    expect(ru).not.toBe('—');
    expect(en).not.toBe('—');
    expect(ru.length).toBeGreaterThan(5);
    expect(en.length).toBeGreaterThan(5);
  });
});

describe('initials', () => {
  it('берёт до двух первых букв слов', () => {
    expect(initials('Иван Петров')).toBe('ИП');
    expect(initials('  anna  ')).toBe('A');
    expect(initials('Пётр Ильич Чайковский')).toBe('ПИ');
    expect(initials('')).toBe('');
  });
});

describe('localInputToIso / isoToLocalInput', () => {
  it('пустые и некорректные значения дают undefined / пустую строку', () => {
    expect(localInputToIso('')).toBeUndefined();
    expect(localInputToIso('nonsense')).toBeUndefined();
    expect(isoToLocalInput(null)).toBe('');
    expect(isoToLocalInput('nonsense')).toBe('');
  });

  it('корректно преобразует локальное время туда и обратно', () => {
    const local = '2030-05-10T14:30';
    const iso = localInputToIso(local);
    expect(iso).toBe(new Date(local).toISOString());
    expect(isoToLocalInput(iso)).toBe(local);
  });
});
