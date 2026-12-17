import type { ReactNode } from 'react';
import type { MarkerDto, MarkerPhotoDto, MarkerType, UserBriefDto } from '@campus-map/shared';
import { Icon } from './Icon';
import { MARKER_META, avatarGradient, isOfficialUser, typeLabelKey } from '../meta';
import type { Lang, Translate } from '../i18n';
import { initials, timeAgo } from '../utils/format';
import { resolvePhotoUrl } from '../utils/photos';

/** Фото метки: mock-ссылки показываются как SVG-заглушка, реальные — через <img>. */
export function PhotoThumb({ photo, t }: { photo: MarkerPhotoDto; t: Translate }) {
  return (
    <span className="photothumb">
      <img
        src={resolvePhotoUrl(photo.url)}
        alt={t('details.photoAlt')}
        className="photothumb__img"
        loading="lazy"
      />
    </span>
  );
}

type AvatarUser = Pick<UserBriefDto, 'display_name' | 'role'>;

export function Avatar({ user, size = 'md' }: { user: AvatarUser | null | undefined; size?: 'sm' | 'md' | 'lg' }) {
  const name = user?.display_name ?? '?';
  return (
    <span className={`avatar avatar--${size}`} style={{ background: avatarGradient(user) }} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function TypeTag({ type, t }: { type: MarkerType; t: Translate }) {
  const meta = MARKER_META[type];
  return (
    <span className={`tag tag--${type}`}>
      <Icon name={meta.icon} size={12} />
      {t(typeLabelKey(type))}
    </span>
  );
}

interface TopBarProps {
  title: string;
  t: Translate;
  onBack?: () => void;
  close?: boolean;
  right?: ReactNode;
  inline?: ReactNode;
}

export function TopBar({ title, t, onBack, close, right, inline }: TopBarProps) {
  return (
    <header className="topbar">
      {onBack ? (
        <button
          type="button"
          className="icon-btn"
          onClick={onBack}
          aria-label={close ? t('common.close') : t('common.back')}
        >
          <Icon name={close ? 'x' : 'chev-left'} size={close ? 20 : 21} />
        </button>
      ) : (
        <span className="topbar__spacer" aria-hidden="true" />
      )}
      {inline ?? <div className="topbar__title">{title}</div>}
      <div className="topbar__right">{right}</div>
    </header>
  );
}

interface TabBarProps {
  active: 'map' | 'notifications' | 'profile';
  unreadCount: number;
  onTab: (tab: 'map' | 'notifications' | 'profile') => void;
  t: Translate;
}

export function TabBar({ active, unreadCount, onTab, t }: TabBarProps) {
  const tabs: Array<{ id: 'map' | 'notifications' | 'profile'; icon: 'map' | 'bell' | 'user'; label: string }> = [
    { id: 'map', icon: 'map', label: t('tabs.map') },
    { id: 'notifications', icon: 'bell', label: t('tabs.notifications') },
    { id: 'profile', icon: 'user', label: t('tabs.profile') },
  ];
  return (
    <nav className="tabbar" aria-label={t('tabs.label')}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={`tab${active === tab.id ? ' is-active' : ''}`}
          onClick={() => onTab(tab.id)}
          aria-current={active === tab.id ? 'page' : undefined}
        >
          <span className="tab__icon">
            <Icon name={tab.icon} size={20} />
            {tab.id === 'notifications' && unreadCount > 0 ? (
              <span className="tab__badge" aria-label={t('notif.unreadCount', { count: unreadCount })}>
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            ) : null}
          </span>
          <span>{tab.label}</span>
        </button>
      ))}
    </nav>
  );
}

interface MarkerRowProps {
  marker: MarkerDto;
  place: string;
  lang: Lang;
  t: Translate;
  onOpen: (id: string) => void;
}

/** Строка метки в списках «Рядом», поиске и фильтрах. */
export function MarkerRow({ marker, place, lang, t, onOpen }: MarkerRowProps) {
  const meta = MARKER_META[marker.type];
  const metaParts = [
    place || null,
    timeAgo(marker.created_at, lang),
    marker.distance_m !== null ? t('common.meters', { n: marker.distance_m }) : null,
  ].filter(Boolean);
  return (
    <button
      type="button"
      className="mrow"
      onClick={() => onOpen(marker.id)}
      aria-label={t('map.markerAria', { type: t(typeLabelKey(marker.type)), text: marker.text })}
    >
      <span className="mrow__icon" style={{ background: meta.color }}>
        <Icon name={meta.icon} size={17} />
      </span>
      <span className="mrow__body">
        <span className="mrow__title">{marker.text}</span>
        <span className="mrow__meta">
          {isOfficialUser(marker.author) ? (
            <span className="tag tag--official">{t('details.official')}</span>
          ) : null}
          {metaParts.join(' · ')}
          {marker.is_expired ? <span className="tag tag--muted mrow__archive">{t('map.archiveTag')}</span> : null}
        </span>
      </span>
      <span className="mrow__chev" aria-hidden="true">
        <Icon name="chev-right" size={16} />
      </span>
    </button>
  );
}

/** Языковой переключатель (RU / EN) с крупной зоной нажатия. */
export function LangSwitch({
  lang,
  onChange,
  t,
}: {
  lang: Lang;
  onChange: (lang: Lang) => void;
  t: Translate;
}) {
  return (
    <div className="langswitch" role="group" aria-label={t('lang.switchLabel')}>
      {(['ru', 'en'] as const).map((code) => (
        <button
          key={code}
          type="button"
          className={lang === code ? 'is-active' : ''}
          aria-pressed={lang === code}
          onClick={() => onChange(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
