import { useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  MARKER_LIMITS,
  UPLOAD_RULES,
  type BuildingDto,
  type MarkerDto,
  type MeDto,
} from '@campus-map/shared';
import type { CampusApi } from '../api/types';
import { Icon } from '../components/Icon';
import { LocationPicker } from '../components/LeafletMaps';
import { Avatar, TopBar } from '../components/ui';
import { describeApiError, type Translate, type TranslationKey } from '../i18n';
import { MARKER_META, TYPE_KEYS, typeLabelKey } from '../meta';
import type { DraftPhoto, MarkerDraft } from '../types';
import { formatPoint } from '../utils/geo';
import { isoToLocalInput } from '../utils/format';
import { draftToCreateCommand, validateDraft } from '../utils/draft';
import { nearestPlaceName } from '../utils/places';

interface AddMarkerScreenProps {
  api: CampusApi;
  me: MeDto;
  draft: MarkerDraft;
  buildings: BuildingDto[];
  t: Translate;
  onDraftChange: (updater: (prev: MarkerDraft) => MarkerDraft) => void;
  onClose: () => void;
  onPublished: (marker: MarkerDto) => void;
  showToast: (text: string) => void;
}

function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div className="field-error" role="alert">
      <Icon name="alert" size={12} />
      <span>{message}</span>
    </div>
  );
}

export function AddMarkerScreen({
  api,
  me,
  draft,
  buildings,
  t,
  onDraftChange,
  onClose,
  onPublished,
  showToast,
}: AddMarkerScreenProps) {
  const [publishing, setPublishing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const idempotencyKeyRef = useRef(newIdempotencyKey());

  const past = (draft.errors ?? {}) as Record<string, string | undefined>;
  const photoRule = UPLOAD_RULES.marker_photo;
  const place = draft.location ? nearestPlaceName(draft.location, buildings) : '';
  const nowLocal = isoToLocalInput(new Date(Date.now() - 60_000).toISOString());
  const eventMax = isoToLocalInput(new Date(Date.now() + MARKER_LIMITS.eventHorizonDays * 86_400_000).toISOString());
  const deadlineMax = isoToLocalInput(
    new Date(Date.now() + MARKER_LIMITS.questionHorizonDays * 86_400_000).toISOString(),
  );

  const patch = (changes: Partial<MarkerDraft>) => {
    onDraftChange((prev) => ({ ...prev, ...changes }));
  };

  const clearError = (key: string, extra: Partial<MarkerDraft> = {}) => {
    onDraftChange((prev) => {
      const errors = { ...prev.errors };
      delete errors[key];
      return { ...prev, ...extra, errors };
    });
  };

  const hint = useMemo(() => {
    if (draft.location) {
      return t('add.pickHintPicked', {
        place: place || t('add.pickPlaceFallback'),
        coords: formatPoint(draft.location),
      });
    }
    return t('add.pickHint');
  }, [draft.location, place, t]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = MARKER_LIMITS.maxPhotos - draft.photos.length;
    if (remaining <= 0) {
      showToast(t('add.photoLimitToast', { max: MARKER_LIMITS.maxPhotos }));
      return;
    }
    const list = Array.from(files).slice(0, remaining);
    setUploading(true);
    const added: DraftPhoto[] = [];
    for (const file of list) {
      if (!photoRule.contentTypes.includes(file.type)) {
        showToast(t('add.photoBadType'));
        continue;
      }
      if (file.size <= 0 || file.size > photoRule.maxBytes) {
        showToast(t('add.photoTooLarge', { mb: Math.round(photoRule.maxBytes / (1024 * 1024)) }));
        continue;
      }
      try {
        const result = await api.uploads.upload(file, 'marker_photo');
        const preview = typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(file) : undefined;
        added.push({ storage_key: result.storage_key, preview });
      } catch (err) {
        showToast(describeApiError(err, t));
      }
    }
    setUploading(false);
    if (added.length > 0) {
      onDraftChange((prev) => ({ ...prev, photos: [...prev.photos, ...added].slice(0, MARKER_LIMITS.maxPhotos) }));
      showToast(
        t('add.photoUploadedToast', {
          count: Math.min(MARKER_LIMITS.maxPhotos, draft.photos.length + added.length),
          max: MARKER_LIMITS.maxPhotos,
        }),
      );
    }
  };

  const removePhoto = (index: number) => {
    const target = draft.photos[index];
    if (target?.preview && typeof URL !== 'undefined' && URL.revokeObjectURL) {
      URL.revokeObjectURL(target.preview);
    }
    onDraftChange((prev) => ({ ...prev, photos: prev.photos.filter((_, i) => i !== index) }));
  };

  const publish = async () => {
    setFormError(null);
    const errors = validateDraft(draft, t);
    if (Object.keys(errors).length > 0) {
      onDraftChange((prev) => ({ ...prev, errors }));
      bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const command = draftToCreateCommand(draft);
    if (!command) return;
    setPublishing(true);
    try {
      const marker = await api.markers.create(command, idempotencyKeyRef.current);
      for (const photo of draft.photos) {
        if (photo.preview && typeof URL !== 'undefined' && URL.revokeObjectURL) URL.revokeObjectURL(photo.preview);
      }
      onPublished(marker);
    } catch (err) {
      setFormError(describeApiError(err, t));
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="screen">
      <TopBar
        title={t('add.title')}
        t={t}
        onBack={onClose}
        close
        right={<span className="tag">{draft.type ? t(typeLabelKey(draft.type)) : t('add.draftTag')}</span>}
      />
      <div className="screen__body" ref={bodyRef}>
        <LocationPicker
          value={draft.location}
          onChange={(location) => clearError('location', { location })}
          hint={
            <>
              <Icon name="pin" size={14} />
              <span>{hint}</span>
            </>
          }
          t={t}
        />
        <FieldError message={past.location} />

        <div className="section-title">{t('add.typeSection')}</div>
        <div className="catgrid">
          {TYPE_KEYS.map((type) => {
            const meta = MARKER_META[type];
            const active = draft.type === type;
            const hintKey = `add.typeHint.${type}` as TranslationKey;
            return (
              <button
                key={type}
                type="button"
                className={`catcard${active ? ' is-active' : ''}`}
                style={{ '--c': meta.color } as CSSProperties}
                aria-pressed={active}
                onClick={() => clearError('type', { type })}
              >
                <span className="catcard__ic">
                  <Icon name={meta.icon} size={18} />
                </span>
                {t(typeLabelKey(type))}
                <small>{t(hintKey)}</small>
              </button>
            );
          })}
        </div>
        <FieldError message={past.type} />

        <label className="field" htmlFor="markerText">
          <span>{t('add.textLabel')}</span>
          <textarea
            id="markerText"
            className={`textarea${past.text ? ' is-invalid' : ''}`}
            maxLength={MARKER_LIMITS.textMaxLength}
            placeholder={t('add.textPlaceholder')}
            value={draft.text}
            onChange={(e) => {
              const value = e.target.value;
              onDraftChange((prev) => {
                const errors = { ...prev.errors };
                delete errors.text;
                return { ...prev, text: value, errors };
              });
            }}
          />
          <div className="counter">
            {draft.text.length}/{MARKER_LIMITS.textMaxLength}
          </div>
        </label>
        <FieldError message={past.text} />

        <div className="section-title">{t('add.detailsSection')}</div>
        {draft.type === 'event' ? (
          <>
            <label className="field" htmlFor="eventAt">
              <span>{t('add.eventDate')}</span>
              <input
                id="eventAt"
                className={`input${past.eventAt ? ' is-invalid' : ''}`}
                type="datetime-local"
                value={draft.eventAt}
                min={nowLocal}
                max={eventMax}
                onChange={(e) => clearError('eventAt', { eventAt: e.target.value })}
              />
            </label>
            <FieldError message={past.eventAt} />
          </>
        ) : null}
        {draft.type === 'question' ? (
          <>
            <label className="field" htmlFor="deadline">
              <span>{t('add.questionDeadline')}</span>
              <input
                id="deadline"
                className={`input${past.deadline ? ' is-invalid' : ''}`}
                type="datetime-local"
                value={draft.deadline}
                min={nowLocal}
                max={deadlineMax}
                onChange={(e) => clearError('deadline', { deadline: e.target.value })}
              />
            </label>
            <FieldError message={past.deadline} />
          </>
        ) : null}
        {draft.type === 'incident' ? (
          <div className="field">
            <span>{t('add.incidentDangerous')}</span>
            <div className="seg" role="group" aria-label={t('add.incidentDangerous')}>
              <button
                type="button"
                className={draft.dangerous === true ? 'is-active' : ''}
                aria-pressed={draft.dangerous === true}
                onClick={() => clearError('dangerous', { dangerous: true })}
              >
                {t('add.incidentYes')}
              </button>
              <button
                type="button"
                className={draft.dangerous === false ? 'is-active' : ''}
                aria-pressed={draft.dangerous === false}
                onClick={() => clearError('dangerous', { dangerous: false })}
              >
                {t('add.incidentNo')}
              </button>
            </div>
            <FieldError message={past.dangerous} />
            <p className="hint">{t('add.incidentNote')}</p>
          </div>
        ) : null}
        {draft.type === 'announcement' ? (
          <div className="banner banner--info">
            <Icon name="info" size={15} />
            <span>{t('add.announcementNote')}</span>
          </div>
        ) : null}
        {!draft.type ? <p className="hint">{t('add.typeHint')}</p> : null}

        <div className="section-title">{t('add.photosSection', { max: MARKER_LIMITS.maxPhotos })}</div>
        <div className="photos">
          {draft.photos.map((photo, index) => (
            <div className="photo" key={`${photo.storage_key}-${index}`}>
              {photo.preview ? (
                <img src={photo.preview} alt="" className="photo__img" />
              ) : (
                <Icon name="photo" size={20} />
              )}
              <button
                type="button"
                className="photo__x"
                onClick={() => removePhoto(index)}
                aria-label={t('add.removePhoto')}
              >
                ✕
              </button>
            </div>
          ))}
          {draft.photos.length < MARKER_LIMITS.maxPhotos ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept={photoRule.contentTypes.join(',')}
                multiple
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => {
                  const files = e.target.files;
                  e.target.value = '';
                  void handleFiles(files);
                }}
              />
              <button
                type="button"
                className="photo-add"
                onClick={() => fileInputRef.current?.click()}
                aria-label={t('add.addPhoto')}
                disabled={uploading}
              >
                <Icon name="plus" size={16} />
                <span>
                  {draft.photos.length}/{MARKER_LIMITS.maxPhotos}
                </span>
              </button>
            </>
          ) : null}
        </div>
        <FieldError message={past.photos} />
        <p className="hint">{t('add.photosHint')}</p>

        <div className="author-chip">
          <Avatar user={me} size="sm" />
          <span>{t('add.publishedAs', { username: me.username })}</span>
        </div>
        {formError ? (
          <div className="field-error" role="alert" style={{ marginTop: 12 }}>
            <Icon name="alert" size={12} />
            <span>{formError}</span>
          </div>
        ) : null}
      </div>
      <div className="screen__footer">
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => void publish()}
          disabled={!draft.type || publishing}
        >
          {publishing ? t('add.publishing') : t('add.publish')}
        </button>
      </div>
    </div>
  );
}
