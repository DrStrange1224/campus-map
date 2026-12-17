import { describe, expect, it } from 'vitest';
import { createTranslator } from '../i18n';
import { emptyDraft, type MarkerDraft } from '../types';
import { draftToCreateCommand, validateDraft } from './draft';

const t = createTranslator('ru');
const NOW = Date.parse('2026-12-17T12:00:00.000Z');
const base: MarkerDraft = {
  ...emptyDraft(),
  type: 'announcement',
  text: 'Важное объявление',
  location: { lat: 55.9305, lon: 37.789 },
};

describe('validateDraft', () => {
  it('требует тип, текст и точку', () => {
    const errors = validateDraft(emptyDraft(), t, NOW);
    expect(Object.keys(errors).sort()).toEqual(['location', 'text', 'type']);
  });

  it('принимает корректное объявление', () => {
    expect(validateDraft(base, t, NOW)).toEqual({});
  });

  it('отклоняет слишком длинный текст', () => {
    const errors = validateDraft({ ...base, text: 'x'.repeat(2001) }, t, NOW);
    expect(errors.text).toBeTruthy();
  });

  it('проверяет дату события: обязательна, в будущем, не дальше года', () => {
    expect(validateDraft({ ...base, type: 'event' }, t, NOW).eventAt).toBeTruthy();
    expect(
      validateDraft({ ...base, type: 'event', eventAt: '2020-01-01T10:00' }, t, NOW).eventAt,
    ).toBeTruthy();
    expect(
      validateDraft({ ...base, type: 'event', eventAt: '2030-01-01T10:00' }, t, NOW).eventAt,
    ).toBeTruthy();
    expect(
      validateDraft({ ...base, type: 'event', eventAt: '2027-01-10T10:00' }, t, NOW),
    ).toEqual({});
  });

  it('проверяет дедлайн вопроса: обязателен, в будущем, не дальше 30 дней', () => {
    expect(validateDraft({ ...base, type: 'question' }, t, NOW).deadline).toBeTruthy();
    expect(
      validateDraft({ ...base, type: 'question', deadline: '2020-01-01T10:00' }, t, NOW).deadline,
    ).toBeTruthy();
    expect(
      validateDraft({ ...base, type: 'question', deadline: '2027-06-01T10:00' }, t, NOW).deadline,
    ).toBeTruthy();
    expect(
      validateDraft({ ...base, type: 'question', deadline: '2026-12-25T10:00' }, t, NOW),
    ).toEqual({});
  });

  it('требует отметку опасности для происшествия', () => {
    expect(validateDraft({ ...base, type: 'incident' }, t, NOW).dangerous).toBeTruthy();
    expect(
      validateDraft({ ...base, type: 'incident', dangerous: false }, t, NOW),
    ).toEqual({});
    expect(
      validateDraft({ ...base, type: 'incident', dangerous: true }, t, NOW),
    ).toEqual({});
  });

  it('ограничивает количество фото', () => {
    const photos = Array.from({ length: 6 }, (_, i) => ({ storage_key: `k${i}` }));
    expect(validateDraft({ ...base, photos }, t, NOW).photos).toBeTruthy();
  });
});

describe('draftToCreateCommand', () => {
  it('возвращает null без типа или локации', () => {
    expect(draftToCreateCommand(emptyDraft())).toBeNull();
    expect(draftToCreateCommand({ ...base, type: null })).toBeNull();
  });

  it('собирает команду для события с ISO-датой', () => {
    const draft: MarkerDraft = {
      ...base,
      type: 'event',
      eventAt: '2027-01-10T10:00',
      photos: [{ storage_key: 'a' }, { storage_key: 'b' }],
    };
    const cmd = draftToCreateCommand(draft);
    expect(cmd).toEqual({
      type: 'event',
      text: 'Важное объявление',
      location: { lat: 55.9305, lon: 37.789 },
      photos: [
        { storage_key: 'a', sort_order: 0 },
        { storage_key: 'b', sort_order: 1 },
      ],
      event_starts_at: new Date('2027-01-10T10:00').toISOString(),
    });
  });

  it('собирает команду для вопроса, происшествия и объявления', () => {
    expect(
      draftToCreateCommand({ ...base, type: 'question', deadline: '2026-12-25T10:00' }),
    ).toMatchObject({
      type: 'question',
      question_deadline: new Date('2026-12-25T10:00').toISOString(),
    });
    expect(
      draftToCreateCommand({ ...base, type: 'incident', dangerous: true }),
    ).toMatchObject({ type: 'incident', incident_is_dangerous: true });
    expect(
      draftToCreateCommand({ ...base, type: 'incident', dangerous: null }),
    ).toMatchObject({ type: 'incident', incident_is_dangerous: false });
    const announcement = draftToCreateCommand(base);
    expect(announcement).toMatchObject({ type: 'announcement' });
    expect(announcement).not.toHaveProperty('event_starts_at');
    expect(announcement).not.toHaveProperty('question_deadline');
    expect(announcement).not.toHaveProperty('incident_is_dangerous');
  });
});
