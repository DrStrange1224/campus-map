import { useEffect, useRef, useState } from 'react';
import {
  COMMENT_LIMITS,
  type BuildingDto,
  type CommentDto,
  type MarkerDto,
  type MeDto,
} from '@campus-map/shared';
import type { CampusApi } from '../api/types';
import { Icon } from '../components/Icon';
import { MiniMap } from '../components/LeafletMaps';
import { ReportDialog } from '../components/ReportDialog';
import { Avatar, PhotoThumb, TopBar, TypeTag } from '../components/ui';
import { describeApiError, type Lang, type Translate } from '../i18n';
import { isModeratorRole, isOfficialUser } from '../meta';
import { formatDateTime, timeAgo } from '../utils/format';
import { nearestPlaceName } from '../utils/places';
import {
  MAX_COMMENT_LEVELS,
  loadCommentThread,
  type CommentNode,
} from '../utils/comments';

interface DetailsScreenProps {
  api: CampusApi;
  markerId: string;
  me: MeDto;
  buildings: BuildingDto[];
  lang: Lang;
  t: Translate;
  /** Увеличивается при realtime-событиях, чтобы перечитать метку и комментарии. */
  refreshKey: number;
  onBack: () => void;
  onChanged: () => void;
  showToast: (text: string) => void;
}

interface CommentItemProps {
  node: CommentNode;
  /** 0 — корневой комментарий, 1+ — вложенный ответ (FR-15). */
  depth: number;
  parentAuthorName?: string;
  meId: string;
  isMod: boolean;
  deletingId: string | null;
  lang: Lang;
  t: Translate;
  onReply: (comment: CommentDto) => void;
  onReport: (comment: CommentDto) => void;
  onDelete: (comment: CommentDto) => void;
}

function CommentItem({
  node,
  depth,
  parentAuthorName,
  meId,
  isMod,
  deletingId,
  lang,
  t,
  onReply,
  onReport,
  onDelete,
}: CommentItemProps) {
  const { comment, replies } = node;
  const isReply = depth > 0;
  const canDelete = comment.author.id === meId || isMod;
  const deleting = deletingId === comment.id;
  const canReply = depth < MAX_COMMENT_LEVELS - 1;
  return (
    <div className={`comment${isReply ? ' comment--reply' : ''}`}>
      <Avatar user={comment.author} size="sm" />
      <div className="comment__body">
        <div className="comment__head">
          <b>{comment.author.display_name}</b>
          {isOfficialUser(comment.author) ? (
            <span className="tag tag--official">{t('details.official')}</span>
          ) : null}
          <span className="comment__time">{timeAgo(comment.created_at, lang)}</span>
        </div>
        {isReply && parentAuthorName ? (
          <div className="comment__to">{t('details.replyTo', { name: parentAuthorName })}</div>
        ) : null}
        <div className="comment__text">{comment.text}</div>
        <div className="comment__actions">
          {canReply ? (
            <button type="button" className="comment__action" onClick={() => onReply(comment)}>
              {t('details.reply')}
            </button>
          ) : null}
          <button
            type="button"
            className="comment__action"
            onClick={() => onReport(comment)}
            aria-label={t('details.reportComment')}
          >
            {t('details.reportComment')}
          </button>
          {canDelete ? (
            <button
              type="button"
              className="comment__action comment__action--danger"
              onClick={() => onDelete(comment)}
              disabled={deleting}
            >
              {t('details.commentDelete')}
            </button>
          ) : null}
        </div>
        {replies.length > 0 ? (
          <div className="comment__replies">
            {replies.map((child) => (
              <CommentItem
                key={child.comment.id}
                node={child}
                depth={depth + 1}
                parentAuthorName={comment.author.display_name}
                meId={meId}
                isMod={isMod}
                deletingId={deletingId}
                lang={lang}
                t={t}
                onReply={onReply}
                onReport={onReport}
                onDelete={onDelete}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Карточка метки: детали, лайки, комментарии, жалобы и действия модератора (FR-14–FR-18). */
export function DetailsScreen({
  api,
  markerId,
  me,
  buildings,
  lang,
  t,
  refreshKey,
  onBack,
  onChanged,
  showToast,
}: DetailsScreenProps) {
  const [marker, setMarker] = useState<MarkerDto | null>(null);
  const [markerError, setMarkerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [markerTick, setMarkerTick] = useState(0);
  const [threads, setThreads] = useState<CommentNode[]>([]);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [commentsTick, setCommentsTick] = useState(0);
  const [reportTarget, setReportTarget] = useState<
    { marker_id: string } | { comment_id: string } | null
  >(null);
  const [liking, setLiking] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [moderating, setModerating] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<CommentDto | null>(null);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const markerRef = useRef<MarkerDto | null>(null);
  markerRef.current = marker;

  // Сброс локального состояния при переходе к другой метке.
  useEffect(() => {
    setMarker(null);
    setMarkerError(null);
    setThreads([]);
    setReplyTo(null);
    setCommentText('');
  }, [markerId]);

  // Загрузка метки (и тихое обновление по realtime).
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.markers
      .get(markerId)
      .then((dto) => {
        if (cancelled) return;
        setMarker(dto);
        setMarkerError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const previous = markerRef.current;
        if (previous && previous.id === markerId) {
          // Метка могла скрыться после жалоб — оставляем карточку с баннером.
          setMarker({ ...previous, status: 'hidden' });
          setMarkerError(null);
        } else {
          setMarker(null);
          setMarkerError(describeApiError(err, t));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // t намеренно не в зависимостях: перезагрузка при смене языка не нужна.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, markerId, refreshKey, markerTick]);

  // Загрузка комментариев: вложенное дерево ответов (FR-15).
  useEffect(() => {
    let cancelled = false;
    setCommentsError(null);
    void (async () => {
      try {
        const built = await loadCommentThread(api, markerId);
        if (!cancelled) setThreads(built);
      } catch (err) {
        if (cancelled) return;
        setThreads([]);
        setCommentsError(describeApiError(err, t));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, markerId, t, refreshKey, commentsTick]);

  const toggleLike = async () => {
    if (!marker || liking) return;
    setLiking(true);
    try {
      const result = marker.liked_by_me
        ? await api.markers.unlike(marker.id)
        : await api.markers.like(marker.id);
      setMarker((prev) =>
        prev && prev.id === marker.id
          ? { ...prev, likes_count: result.likes_count, liked_by_me: result.liked_by_me }
          : prev,
      );
      onChanged();
    } catch (err) {
      showToast(describeApiError(err, t));
    } finally {
      setLiking(false);
    }
  };

  const resolveMarker = async () => {
    if (!marker || resolving) return;
    setResolving(true);
    try {
      const updated = await api.markers.resolve(marker.id);
      setMarker(updated);
      showToast(t('details.resolvedToast'));
      onChanged();
    } catch (err) {
      showToast(describeApiError(err, t));
    } finally {
      setResolving(false);
    }
  };

  const share = async () => {
    if (!marker) return;
    const url = `https://campus-map.ru/m/${marker.id}`;
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('clipboard unavailable');
      }
      await navigator.clipboard.writeText(url);
      showToast(t('details.shareToast'));
    } catch {
      showToast(t('details.shareFailed', { url }));
    }
  };

  const moderate = async (action: 'hide' | 'block') => {
    if (!marker || moderating) return;
    setModerating(true);
    try {
      if (action === 'hide') {
        await api.moderation.apply({
          target_type: 'marker',
          target_id: marker.id,
          action: 'hide',
          reason: t('moderation.cardHideReason'),
        });
        showToast(t('details.markerHiddenToast'));
      } else {
        await api.moderation.apply({
          target_type: 'user',
          target_id: marker.author.id,
          action: 'block',
          reason: t('moderation.cardBlockReason'),
        });
        showToast(t('details.authorBlockedToast'));
      }
      setMarkerTick((v) => v + 1);
      onChanged();
    } catch (err) {
      showToast(describeApiError(err, t));
    } finally {
      setModerating(false);
    }
  };

  const submitComment = async () => {
    if (!marker || sending) return;
    const text = commentText.trim();
    if (!text) {
      showToast(t('details.commentEmpty'));
      return;
    }
    if (text.length > COMMENT_LIMITS.textMaxLength) {
      showToast(t('details.commentTooLong', { max: COMMENT_LIMITS.textMaxLength }));
      return;
    }
    setSending(true);
    try {
      const parentId = replyTo ? replyTo.id : undefined;
      await api.comments.create(
        marker.id,
        parentId ? { text, parent_id: parentId } : { text },
      );
      setCommentText('');
      setReplyTo(null);
      setCommentsTick((v) => v + 1);
      setMarker((prev) =>
        prev && prev.id === marker.id
          ? { ...prev, comments_count: prev.comments_count + 1 }
          : prev,
      );
      showToast(t('details.commentAddedToast'));
      onChanged();
    } catch (err) {
      showToast(describeApiError(err, t));
    } finally {
      setSending(false);
    }
  };

  const deleteComment = async (comment: CommentDto) => {
    if (deletingId) return;
    setDeletingId(comment.id);
    try {
      await api.comments.remove(comment.id);
      showToast(t('details.commentDeletedToast'));
      setCommentsTick((v) => v + 1);
      if (replyTo?.id === comment.id) setReplyTo(null);
      setMarker((prev) =>
        prev && prev.id === markerId
          ? { ...prev, comments_count: Math.max(0, prev.comments_count - 1) }
          : prev,
      );
      onChanged();
    } catch (err) {
      showToast(describeApiError(err, t));
    } finally {
      setDeletingId(null);
    }
  };

  const handleReportSubmitted = () => {
    setReportTarget(null);
    const wasPublished = marker?.status === 'published';
    setMarkerTick((v) => v + 1);
    setCommentsTick((v) => v + 1);
    onChanged();
    // Проверяем, не скрылась ли метка автоматически после третьей жалобы (FR-17).
    api.markers
      .get(markerId)
      .then((fresh) => {
        setMarker(fresh);
        if (wasPublished && fresh.status === 'hidden') {
          showToast(t('details.reportHidden'));
        } else {
          showToast(t('report.sentToast'));
        }
      })
      .catch(() => {
        setMarker((prev) => (prev ? { ...prev, status: 'hidden' } : prev));
        showToast(wasPublished ? t('details.reportHidden') : t('report.sentToast'));
      });
  };

  if (!marker) {
    return (
      <div className="screen">
        <TopBar title={t('details.title')} t={t} onBack={onBack} />
        {loading ? (
          <div className="empty">
            <div className="empty__ic">
              <Icon name="clock" size={20} />
            </div>
            {t('common.loading')}
          </div>
        ) : (
          <div className="empty" role="alert">
            <div className="empty__ic">
              <Icon name="alert" size={20} />
            </div>
            {markerError ?? t('details.notFound')}
            {markerError ? (
              <>
                <br />
                {t('details.notFound')}
              </>
            ) : null}
          </div>
        )}
      </div>
    );
  }

  const isAuthor = marker.author.id === me.id;
  const isMod = isModeratorRole(me.role);
  const isResolved = Boolean(marker.resolved_at);
  const canResolve =
    marker.type === 'question' && !marker.resolved_at && (isAuthor || isMod);
  const place = nearestPlaceName(marker.location, buildings);

  return (
    <div className="screen">
      <TopBar
        title={t('details.title')}
        t={t}
        onBack={onBack}
        right={
          <button
            type="button"
            className="icon-btn"
            onClick={() => void share()}
            aria-label={t('details.share')}
            title={t('details.share')}
          >
            <Icon name="share" size={19} />
          </button>
        }
      />
      <div className="screen__body">
        <div className="detail-head">
          <div className="detail-head__tags">
            <TypeTag type={marker.type} t={t} />
            {isResolved ? (
              <span className="tag tag--announcement">
                <Icon name="check" size={11} />
                {t('details.resolved')}
              </span>
            ) : (
              <span className="tag tag--muted">{t('details.active')}</span>
            )}
          </div>
          {isAuthor ? <span className="tag tag--muted">{t('details.myMarker')}</span> : null}
        </div>

        <h2 className="detail-title">{marker.text}</h2>

        {marker.photos.length > 0 ? (
          <div className="detail-photos">
            {[...marker.photos]
              .sort((a, b) => a.sort_order - b.sort_order)
              .map((photo) => (
                <PhotoThumb key={photo.id} photo={photo} t={t} />
              ))}
          </div>
        ) : null}

        <div className="detail-meta">
          <Avatar user={marker.author} size="sm" />
          <span>
            <b>{marker.author.display_name}</b>
            {isOfficialUser(marker.author) ? (
              <>
                {' · '}
                <span className="tag tag--official">{t('details.official')}</span>
              </>
            ) : null}
            {' · '}
            {timeAgo(marker.created_at, lang)}
          </span>
        </div>

        {marker.status === 'hidden' ? (
          <div className="banner banner--muted">
            <Icon name="eye-off" size={15} />
            <span>{t('details.hiddenBanner')}</span>
          </div>
        ) : null}
        {marker.type === 'incident' && marker.incident_is_dangerous === true ? (
          <div className="banner banner--danger">
            <Icon name="alert" size={16} />
            <span>{t('details.dangerousBanner')}</span>
          </div>
        ) : null}
        {marker.type === 'incident' && marker.incident_is_dangerous === false ? (
          <div className="banner banner--info">
            <Icon name="info" size={15} />
            <span>{t('details.notDangerousBanner')}</span>
          </div>
        ) : null}

        <MiniMap
          location={marker.location}
          type={marker.type}
          ariaLabel={t('details.minimapAria', {
            place: place || t('add.pickPlaceFallback'),
          })}
        />

        <div className="statrow">
          <button
            type="button"
            className={`stat${marker.liked_by_me ? ' is-active' : ''}`}
            onClick={() => void toggleLike()}
            aria-pressed={marker.liked_by_me}
            aria-label={`${t('details.likes')}: ${marker.likes_count}`}
            disabled={liking}
          >
            <Icon name="thumb" size={16} />
            <b>{marker.likes_count}</b>
            <span>{t('details.likes')}</span>
          </button>
          <div className="stat stat--static">
            <Icon name="comment" size={16} />
            <b>{marker.comments_count}</b>
            <span>{t('details.comments')}</span>
          </div>
          {marker.type === 'event' && marker.event_starts_at ? (
            <div className="stat stat--static stat--date">
              <Icon name="clock" size={16} />
              <b>{formatDateTime(marker.event_starts_at, lang)}</b>
              <span>{t('details.when')}</span>
            </div>
          ) : null}
          {marker.type === 'question' && marker.question_deadline ? (
            <div className="stat stat--static stat--date">
              <Icon name="clock" size={16} />
              <b>{formatDateTime(marker.question_deadline, lang)}</b>
              <span>{t('details.deadlineLabel')}</span>
            </div>
          ) : null}
        </div>

        <div className="detail-actions">
          {canResolve ? (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => void resolveMarker()}
              disabled={resolving}
            >
              <Icon name="check" size={15} />
              {t('details.resolve')}
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setReportTarget({ marker_id: marker.id })}
          >
            <Icon name="flag" size={15} />
            {t('details.report')}
          </button>
        </div>
        {isMod ? (
          <div className="detail-actions detail-actions--danger">
            <button
              type="button"
              className="btn btn--danger btn--sm"
              onClick={() => void moderate('hide')}
              disabled={moderating}
            >
              {t('details.modHide')}
            </button>
            <button
              type="button"
              className="btn btn--danger btn--sm"
              onClick={() => void moderate('block')}
              disabled={moderating}
            >
              {t('details.modBlock')}
            </button>
          </div>
        ) : null}

        <div className="section-title">
          {t('details.commentsSection', { count: marker.comments_count })}
        </div>
        <div className="card card--comments">
          {commentsError ? (
            <div className="field-error" role="alert">
              <Icon name="alert" size={12} />
              <span>
                {t('details.commentsLoadError')}: {commentsError}
              </span>
            </div>
          ) : null}
          {threads.length === 0 && !commentsError ? (
            <p className="hint">{t('details.noComments')}</p>
          ) : null}
          {threads.map((node) => (
            <div className="comment-thread" key={node.comment.id}>
              <CommentItem
                node={node}
                depth={0}
                meId={me.id}
                isMod={isMod}
                deletingId={deletingId}
                lang={lang}
                t={t}
                onReply={setReplyTo}
                onReport={(c) => setReportTarget({ comment_id: c.id })}
                onDelete={(c) => void deleteComment(c)}
              />
            </div>
          ))}

          {replyTo ? (
            <div className="composer__reply">
              <span>{t('details.replyTo', { name: replyTo.author.display_name })}</span>
              <button
                type="button"
                className="textbtn"
                onClick={() => setReplyTo(null)}
                aria-label={t('details.cancelReply')}
              >
                {t('details.cancelReply')}
              </button>
            </div>
          ) : null}
          <form
            className="composer"
            onSubmit={(event) => {
              event.preventDefault();
              void submitComment();
            }}
          >
            <Avatar user={me} size="sm" />
            <input
              className="input"
              value={commentText}
              onChange={(event) => setCommentText(event.target.value)}
              maxLength={COMMENT_LIMITS.textMaxLength}
              placeholder={
                replyTo
                  ? t('details.replyPlaceholder', { name: replyTo.author.display_name })
                  : t('details.commentPlaceholder')
              }
              aria-label={
                replyTo
                  ? t('details.replyPlaceholder', { name: replyTo.author.display_name })
                  : t('details.commentPlaceholder')
              }
            />
            <button
              type="submit"
              className="composer__send"
              disabled={sending || !commentText.trim()}
              aria-label={t('details.sendComment')}
              title={t('details.sendComment')}
            >
              <Icon name="send" size={16} />
            </button>
          </form>
        </div>

        <p className="hint">{t('details.linkHint', { id: marker.id })}</p>
      </div>

      {reportTarget ? (
        <ReportDialog
          api={api}
          target={reportTarget}
          t={t}
          onClose={() => setReportTarget(null)}
          onSubmitted={handleReportSubmitted}
        />
      ) : null}
    </div>
  );
}
