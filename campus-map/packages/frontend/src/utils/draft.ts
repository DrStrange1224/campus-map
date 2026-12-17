import { MARKER_LIMITS, type CreateMarkerCommand } from '@campus-map/shared';
import type { Translate } from '../i18n';
import type { MarkerDraft } from '../types';
import { localInputToIso } from './format';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Клиентская валидация черновика по правилам @campus-map/shared (FR-09, FR-10).
 * Возвращает словарь ошибок по полям; пустой объект — черновик корректен.
 */
export function validateDraft(
  draft: MarkerDraft,
  t: Translate,
  now: number = Date.now(),
): Record<string, string> {
  const errors: Record<string, string> = {};
  const type = draft.type;
  if (!type) errors.type = t('add.err.typeRequired');

  const text = draft.text.trim();
  if (!text) {
    errors.text = t('add.err.textRequired');
  } else if (text.length > MARKER_LIMITS.textMaxLength) {
    errors.text = t('add.err.textTooLong', { max: MARKER_LIMITS.textMaxLength });
  }

  if (!draft.location) errors.location = t('add.err.locationRequired');

  if (type === 'event') {
    if (!draft.eventAt) {
      errors.eventAt = t('add.err.eventRequired');
    } else {
      const ms = Date.parse(localInputToIso(draft.eventAt) ?? '');
      if (!Number.isFinite(ms)) errors.eventAt = t('add.err.eventInvalid');
      else if (ms <= now) errors.eventAt = t('add.err.eventPast');
      else if (ms > now + MARKER_LIMITS.eventHorizonDays * DAY_MS) {
        errors.eventAt = t('add.err.eventTooFar');
      }
    }
  }

  if (type === 'question') {
    if (!draft.deadline) {
      errors.deadline = t('add.err.deadlineRequired');
    } else {
      const ms = Date.parse(localInputToIso(draft.deadline) ?? '');
      if (!Number.isFinite(ms)) errors.deadline = t('add.err.deadlineInvalid');
      else if (ms <= now) errors.deadline = t('add.err.deadlinePast');
      else if (ms > now + MARKER_LIMITS.questionHorizonDays * DAY_MS) {
        errors.deadline = t('add.err.deadlineTooFar');
      }
    }
  }

  if (type === 'incident' && draft.dangerous === null) {
    errors.dangerous = t('add.err.dangerousRequired');
  }

  if (draft.photos.length > MARKER_LIMITS.maxPhotos) {
    errors.photos = t('add.err.tooManyPhotos', { max: MARKER_LIMITS.maxPhotos });
  }

  return errors;
}

/** Собирает CreateMarkerCommand из валидного черновика. */
export function draftToCreateCommand(draft: MarkerDraft): CreateMarkerCommand | null {
  if (!draft.type || !draft.location) return null;
  const command: CreateMarkerCommand = {
    type: draft.type,
    text: draft.text.trim(),
    location: { lat: draft.location.lat, lon: draft.location.lon },
    photos: draft.photos.map((photo, index) => ({
      storage_key: photo.storage_key,
      sort_order: index,
    })),
  };
  if (draft.type === 'event') {
    const startsAt = localInputToIso(draft.eventAt);
    if (startsAt) command.event_starts_at = startsAt;
  } else if (draft.type === 'question') {
    const deadline = localInputToIso(draft.deadline);
    if (deadline) command.question_deadline = deadline;
  } else if (draft.type === 'incident') {
    command.incident_is_dangerous = draft.dangerous === true;
  }
  return command;
}
