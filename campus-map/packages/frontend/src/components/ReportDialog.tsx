import { useEffect, useRef, useState } from 'react';
import { REPORT_REASONS, type CreateReportRequest, type ReportReason } from '@campus-map/shared';
import type { CampusApi } from '../api/types';
import { describeApiError, type Translate } from '../i18n';
import { REPORT_REASON_KEYS } from '../meta';
import { Icon } from './Icon';

interface ReportDialogProps {
  api: CampusApi;
  target: { marker_id: string } | { comment_id: string };
  t: Translate;
  onClose: () => void;
  onSubmitted: () => void;
}

/** Модальное окно жалобы на метку или комментарий (FR-17). */
export function ReportDialog({ api, target, t, onClose, onSubmitted }: ReportDialogProps) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstReasonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    firstReasonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const submit = async () => {
    if (!reason || pending) return;
    setPending(true);
    setError(null);
    const command: CreateReportRequest = { ...target, reason };
    try {
      await api.reports.create(command);
      onSubmitted();
    } catch (err) {
      setError(describeApiError(err, t));
    } finally {
      setPending(false);
    }
  };

  return (
    <div
      className="modal"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal__sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reportDialogTitle"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal__head">
          <h3 id="reportDialogTitle">{t('report.title')}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            <Icon name="x" size={18} />
          </button>
        </div>
        <p className="hint" style={{ marginTop: 4 }}>
          {t('report.hint')}
        </p>
        <div className="reasons" role="radiogroup" aria-label={t('report.title')}>
          {REPORT_REASONS.map((key, index) => {
            const active = reason === key;
            return (
              <button
                key={key}
                ref={index === 0 ? firstReasonRef : undefined}
                type="button"
                role="radio"
                aria-checked={active}
                className={`reason${active ? ' is-active' : ''}`}
                onClick={() => {
                  setReason(key);
                  setError(null);
                }}
              >
                <span className="reason__check" aria-hidden="true">
                  {active ? <Icon name="check" size={11} stroke={3} /> : null}
                </span>
                {t(REPORT_REASON_KEYS[key])}
              </button>
            );
          })}
        </div>
        {error ? (
          <div className="field-error" role="alert" style={{ marginBottom: 10 }}>
            <Icon name="alert" size={12} />
            <span>{error}</span>
          </div>
        ) : null}
        <button
          type="button"
          className="btn btn--primary btn--block"
          disabled={!reason || pending}
          onClick={() => void submit()}
        >
          {pending ? t('common.loading') : t('report.submit')}
        </button>
        <p className="fineprint" style={{ marginTop: 10 }}>
          {t('report.fineprint')}
        </p>
      </div>
    </div>
  );
}
