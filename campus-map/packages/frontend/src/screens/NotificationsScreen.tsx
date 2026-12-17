import { useMemo, type CSSProperties, type ReactNode } from 'react';
import type { MarkerDto, NotificationDto } from '@campus-map/shared';
import { Icon, type IconName } from '../components/Icon';
import { TopBar } from '../components/ui';
import type { Lang, Translate } from '../i18n';
import { timeAgo } from '../utils/format';

interface NotificationsScreenProps {
  notifications: NotificationDto[];
  markers: MarkerDto[];
  lang: Lang;
  t: Translate;
  tabbar?: ReactNode;
  onOpen: (notification: NotificationDto) => void;
  onMarkAllRead: () => void;
}

const NOTIF_VISUAL: Record<NotificationDto['type'], { icon: IconName; color: string }> = {
  mention: { icon: 'user', color: '#2f80ed' },
  reply: { icon: 'comment', color: '#27ae60' },
  moderation: { icon: 'shield', color: '#eb5757' },
};

/** Лента уведомлений: отметка прочитанным, переход к метке, realtime-обновления (FR-15). */
export function NotificationsScreen({
  notifications,
  markers,
  lang,
  t,
  tabbar,
  onOpen,
  onMarkAllRead,
}: NotificationsScreenProps) {
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const markerText = useMemo(() => {
    const map = new Map<string, string>();
    for (const marker of markers) map.set(marker.id, marker.text);
    return map;
  }, [markers]);

  return (
    <div className="screen">
      <TopBar
        title={t('notif.title')}
        t={t}
        right={
          <button
            type="button"
            className="textbtn"
            onClick={onMarkAllRead}
            disabled={unreadCount === 0}
          >
            {t('notif.markAll')}
          </button>
        }
      />
      <div className="screen__body screen__body--flush-top">
        <p className="hint notif-hint">
          {unreadCount > 0
            ? t('notif.unreadCount', { count: unreadCount })
            : t('notif.allRead')}
        </p>
        {notifications.length === 0 ? (
          <div className="empty">
            <div className="empty__ic">
              <Icon name="bell" size={20} />
            </div>
            {t('notif.empty')}
          </div>
        ) : (
          <div className="card notif-card">
            {notifications.map((notification) => {
              const visual = NOTIF_VISUAL[notification.type];
              const markerRef = notification.marker_id
                ? markerText.get(notification.marker_id)
                : undefined;
              const actorLine = notification.actor
                ? t(`notif.actor.${notification.type}`, {
                    actor: notification.actor.display_name,
                  })
                : t('notif.actor.unknown');
              const subParts = [
                actorLine,
                markerRef ? t('notif.markerRef', { text: markerRef }) : null,
              ].filter(Boolean);
              const title = t(`notif.item.${notification.type}`);
              return (
                <button
                  key={notification.id}
                  type="button"
                  className={`notif${notification.is_read ? ' is-read' : ''}`}
                  onClick={() => onOpen(notification)}
                  aria-label={`${title}: ${subParts.join('. ')}`}
                >
                  <span
                    className="notif__ic"
                    style={{ '--c': visual.color } as CSSProperties}
                    aria-hidden="true"
                  >
                    <Icon name={visual.icon} size={17} />
                  </span>
                  <span className="notif__body">
                    <span className="notif__title">{title}</span>
                    <span className="notif__sub">{subParts.join(' · ')}</span>
                    <span className="notif__time">
                      {timeAgo(notification.created_at, lang)}
                    </span>
                  </span>
                  {!notification.is_read ? (
                    <span className="notif__dot" aria-hidden="true" />
                  ) : null}
                </button>
              );
            })}
          </div>
        )}
        <p className="hint notif-hint">{t('notif.hint')}</p>
      </div>
      {tabbar}
    </div>
  );
}
