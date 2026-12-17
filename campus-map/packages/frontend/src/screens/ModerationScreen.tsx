import { useEffect, useRef, useState } from 'react';
import {
  PAGINATION,
  type ApplyModerationActionRequest,
  type MarkerPhotoDto,
  type MeDto,
  type ModerationActionDto,
  type ReportDto,
} from '@campus-map/shared';
import type { CampusApi } from '../api/types';
import { Icon } from '../components/Icon';
import { PhotoThumb, TopBar } from '../components/ui';
import { describeApiError, type Lang, type Translate, type TranslationKey } from '../i18n';
import { REPORT_REASON_KEYS, isModeratorRole } from '../meta';
import { timeAgo } from '../utils/format';

interface ModerationScreenProps {
  api: CampusApi;
  me: MeDto;
  lang: Lang;
  t: Translate;
  onBack: () => void;
  onChanged: () => void;
  showToast: (text: string) => void;
}

interface TargetInfo {
  authorName: string | null;
  authorId: string | null;
  markerStatus: string | null;
  photos: MarkerPhotoDto[];
}

const EMPTY_TARGET_INFO: TargetInfo = {
  authorName: null,
  authorId: null,
  markerStatus: null,
  photos: [],
};

/** Панель модерации: очередь жалоб, быстрые действия с причиной и журнал аудита (FR-18, NFR-05). */
export function ModerationScreen({
  api,
  me,
  lang,
  t,
  onBack,
  onChanged,
  showToast,
}: ModerationScreenProps) {
  const isModerator = isModeratorRole(me.role);
  const [reports, setReports] = useState<ReportDto[]>([]);
  const [history, setHistory] = useState<ModerationActionDto[]>([]);
  const [targetInfo, setTargetInfo] = useState<Record<string, TargetInfo>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const resolveTargets = async (queue: ReportDto[]): Promise<Record<string, TargetInfo>> => {
    const unique = new Map<string, ReportDto['target']>();
    for (const report of queue) {
      unique.set(`${report.target.type}:${report.target.id}`, report.target);
    }
    const pairs = await Promise.all(
      Array.from(unique.entries()).map(async ([key, target]) => {
        let info: TargetInfo = EMPTY_TARGET_INFO;
        try {
          if (target.type === 'marker') {
            const marker = await api.markers.get(target.id);
            info = {
              authorName: marker.author.display_name,
              authorId: marker.author.id,
              markerStatus: marker.status,
              photos: marker.photos,
            };
          } else if (target.type === 'comment') {
            const comment = await api.comments.byId(target.id);
            info = {
              authorName: comment.author.display_name,
              authorId: comment.author.id,
              markerStatus: comment.status === 'hidden' ? 'hidden' : null,
              photos: [],
            };
          }
        } catch {
          // Объект удалён или недоступен — покажем «автор не найден».
        }
        return [key, info] as const;
      }),
    );
    const result: Record<string, TargetInfo> = {};
    for (const [key, info] of pairs) result[key] = info;
    return result;
  };

  const loadData = async () => {
    if (!isModeratorRole(me.role)) return;
    setLoading(true);
    setError(null);
    try {
      const [queuePage, historyPage] = await Promise.all([
        api.reports.queue({ status: 'pending', limit: PAGINATION.maxLimit }),
        api.moderation.history({ limit: PAGINATION.maxLimit }),
      ]);
      const info = await resolveTargets(queuePage.items);
      if (!mountedRef.current) return;
      setReports(queuePage.items);
      setHistory(historyPage.items);
      setTargetInfo(info);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(describeApiError(err, t));
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!isModeratorRole(me.role)) {
      setLoading(false);
      return;
    }
    void loadData();
    // Перезагрузка при смене роли или языка (локализация сообщений об ошибках).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, me.role, t]);

  const defaultReason = (report: ReportDto): string =>
    t('moderation.reasonPrefix', { reason: t(REPORT_REASON_KEYS[report.reason]) });

  const applyAction = async (
    report: ReportDto,
    action: ApplyModerationActionRequest['action'],
  ) => {
    if (pendingId) return;
    const info = targetInfo[`${report.target.type}:${report.target.id}`];
    let targetType: ApplyModerationActionRequest['target_type'];
    let targetId: string;
    if (action === 'block') {
      if (!info?.authorId) {
        showToast(t('moderation.authorUnknown'));
        return;
      }
      targetType = 'user';
      targetId = info.authorId;
    } else {
      targetType = report.target.type;
      targetId = report.target.id;
    }
    const reason = (reasons[report.id] ?? defaultReason(report)).trim();
    if (!reason) {
      showToast(t('moderation.reasonRequired'));
      return;
    }
    setPendingId(report.id);
    try {
      await api.moderation.apply({
        report_id: report.id,
        target_type: targetType,
        target_id: targetId,
        action,
        reason,
      });
      const toastKey: TranslationKey =
        action === 'approve'
          ? 'moderation.approveToast'
          : action === 'hide'
            ? 'moderation.hideToast'
            : action === 'delete'
              ? 'moderation.deleteToast'
              : 'moderation.blockToast';
      showToast(t(toastKey));
      await loadData();
      onChanged();
    } catch (err) {
      showToast(describeApiError(err, t));
    } finally {
      if (mountedRef.current) setPendingId(null);
    }
  };

  if (!isModerator) {
    return (
      <div className="screen">
        <TopBar title={t('moderation.title')} t={t} onBack={onBack} />
        <div className="empty" role="alert">
          <div className="empty__ic">
            <Icon name="shield" size={20} />
          </div>
          {t('moderation.denied')}
        </div>
      </div>
    );
  }

  const groupCounts = new Map<string, number>();
  for (const report of reports) {
    const key = `${report.target.type}:${report.target.id}`;
    groupCounts.set(key, (groupCounts.get(key) ?? 0) + 1);
  }

  return (
    <div className="screen">
      <TopBar
        title={t('moderation.title')}
        t={t}
        onBack={onBack}
        right={<span className="tag">{t('moderation.queueCount', { count: reports.length })}</span>}
      />
      <div className="screen__body">
        {error ? (
          <div className="field-error" role="alert" style={{ marginBottom: 10 }}>
            <Icon name="alert" size={12} />
            <span>{error}</span>
          </div>
        ) : null}

        {loading && reports.length === 0 ? (
          <div className="empty">
            <div className="empty__ic">
              <Icon name="clock" size={20} />
            </div>
            {t('common.loading')}
          </div>
        ) : reports.length === 0 ? (
          <div className="empty">
            <div className="empty__ic">
              <Icon name="check" size={20} />
            </div>
            {t('moderation.empty')}
          </div>
        ) : (
          reports.map((report) => {
            const key = `${report.target.type}:${report.target.id}`;
            const info = targetInfo[key] ?? EMPTY_TARGET_INFO;
            const groupCount = groupCounts.get(key) ?? 1;
            const author = info.authorName ?? t('moderation.authorUnknown');
            const reasonValue = reasons[report.id] ?? defaultReason(report);
            const busy = pendingId === report.id;
            return (
              <div className="report" key={report.id}>
                <div className="report__top">
                  <span className="tag tag--incident">
                    {t(REPORT_REASON_KEYS[report.reason])}
                  </span>
                  <span className="report__tags">
                    {info.markerStatus === 'hidden' ? (
                      <span className="tag tag--muted">{t('moderation.autoHidden')}</span>
                    ) : null}
                    <span className="tag tag--muted">
                      {t('moderation.reportsCount', { count: groupCount })}
                    </span>
                  </span>
                </div>
                <div className="report__text">
                  <b>{t(`moderation.target.${report.target.type}`)}:</b>{' '}
                  {report.target.preview}
                </div>
                {info.photos.length > 0 ? (
                  <div className="report__photos">
                    {[...info.photos]
                      .sort((a, b) => a.sort_order - b.sort_order)
                      .map((photo) => (
                        <PhotoThumb key={photo.id} photo={photo} t={t} />
                      ))}
                  </div>
                ) : null}
                <div className="report__meta">
                  {t('moderation.author', { author })} ·{' '}
                  {t('moderation.reportedBy', { username: report.reporter.username })} ·{' '}
                  {timeAgo(report.created_at, lang)}
                </div>
                <label className="report__reason">
                  <span className="sr-only">{t('moderation.reasonPlaceholder')}</span>
                  <input
                    className="input report__reason-input"
                    value={reasonValue}
                    onChange={(event) =>
                      setReasons((prev) => ({ ...prev, [report.id]: event.target.value }))
                    }
                    placeholder={t('moderation.reasonPlaceholder')}
                    aria-label={t('moderation.reasonPlaceholder')}
                    maxLength={300}
                    disabled={busy}
                  />
                </label>
                <div className="report__actions">
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    disabled={busy}
                    onClick={() => void applyAction(report, 'approve')}
                  >
                    {t('moderation.approve')}
                  </button>
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    disabled={busy}
                    onClick={() => void applyAction(report, 'hide')}
                  >
                    {t('moderation.hide')}
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    disabled={busy}
                    onClick={() => void applyAction(report, 'delete')}
                  >
                    {t('moderation.delete')}
                  </button>
                  {info.authorId ? (
                    <button
                      type="button"
                      className="btn btn--danger btn--sm"
                      disabled={busy}
                      onClick={() => void applyAction(report, 'block')}
                    >
                      {t('moderation.block')}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })
        )}

        <div className="section-title">{t('moderation.auditTitle')}</div>
        {history.length === 0 ? (
          <p className="hint">{t('moderation.auditEmpty')}</p>
        ) : (
          <div className="card card--audit">
            {history.map((entry) => (
              <div className="audit" key={entry.id}>
                <Icon name="shield" size={15} />
                <div className="audit__body">
                  <div className="audit__title">
                    <b>{t(`moderation.action.${entry.action}`)}</b> ·{' '}
                    {t(`moderation.target.${entry.target_type}`)}
                  </div>
                  <div className="audit__meta">
                    {entry.moderator.display_name} · {timeAgo(entry.created_at, lang)}
                  </div>
                  <div className="audit__reason">«{entry.reason}»</div>
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="hint">{t('moderation.hint')}</p>
      </div>
    </div>
  );
}
