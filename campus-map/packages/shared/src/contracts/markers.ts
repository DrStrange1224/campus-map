import type { MarkerType } from '../enums';

/** Поля, обязательность которых зависит от типа метки (FR-10). */
export type MarkerTypeField = 'event_starts_at' | 'question_deadline' | 'incident_is_dangerous';

export interface MarkerTypeRule {
  requiredFields: readonly MarkerTypeField[];
  /** Дополнительные ограничения значений обязательных полей. */
  valueRules: readonly string[];
}

/**
 * Правила валидации по типу метки (FR-09, FR-10).
 * Общие правила: text 1–2000, photos <= 5, location обязательна, type неизменяем.
 */
export const MARKER_TYPE_RULES: Record<MarkerType, MarkerTypeRule> = {
  event: {
    requiredFields: ['event_starts_at'],
    valueRules: ['event_starts_at: дата в будущем, не более 1 года вперёд'],
  },
  question: {
    requiredFields: ['question_deadline'],
    valueRules: ['question_deadline: позже now, не более 30 дней вперёд'],
  },
  incident: {
    requiredFields: ['incident_is_dangerous'],
    valueRules: ['incident_is_dangerous: boolean, обязательно указано true или false'],
  },
  announcement: {
    requiredFields: [],
    valueRules: [],
  },
};

/** Тип метки нельзя изменить после публикации (FR-09). */
export const MARKER_TYPE_IMMUTABLE = true;
