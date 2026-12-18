import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  GLOBAL_ROOM,
  PAGINATION,
  markerRoom,
  userRoom,
  type BuildingDto,
  type MarkerDto,
  type MarkerType,
  type MeDto,
  type NotificationDto,
  type PoiDto,
  type RealtimeEventMessage,
  type RealtimeEventPayloads,
  type RealtimeRoom,
  type SearchResultDto,
} from '@campus-map/shared';
import { api } from './api';
import type { RealtimeStatus } from './api/types';
import { CAMPUS_CENTER } from './api/mockData';
import { Icon } from './components/Icon';
import { TabBar } from './components/ui';
import { createTranslator, describeApiError, type Lang } from './i18n';
import { isModeratorRole } from './meta';
import { AddMarkerScreen } from './screens/AddMarkerScreen';
import { LoginScreen, RegisterScreen } from './screens/AuthScreens';
import { BuildingsScreen } from './screens/BuildingsScreen';
import { DetailsScreen } from './screens/DetailsScreen';
import { FiltersScreen } from './screens/FiltersScreen';
import { MapScreen } from './screens/MapScreen';
import { ModerationScreen } from './screens/ModerationScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { SearchScreen } from './screens/SearchScreen';
import {
  DEFAULT_FILTERS,
  buildMarkerQuery,
  emptyDraft,
  type MapFilters,
  type MapFocus,
  type MarkerDraft,
  type Screen,
} from './types';
import {
  clearDraft,
  loadAuth,
  loadDraft,
  loadFilters,
  loadLang,
  saveAuth,
  saveDraft,
  saveFilters,
  saveLang,
} from './utils/storage';

interface ToastItem {
  id: number;
  text: string;
}

export default function App() {
  /* ---------------- Локальные настройки (NFR-06, FR-11) ---------------- */
  const [lang, setLang] = useState<Lang>(() => loadLang());
  const t = useMemo(() => createTranslator(lang), [lang]);
  const tRef = useRef(t);
  tRef.current = t;

  const [filters, setFilters] = useState<MapFilters>(() => loadFilters());
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  const [draft, setDraft] = useState<MarkerDraft>(() => loadDraft());

  /* ---------------- Сессия и данные ---------------- */
  const [me, setMe] = useState<MeDto | null>(null);
  const [booting, setBooting] = useState(true);
  const [screen, setScreen] = useState<Screen>('login');
  const [buildings, setBuildings] = useState<BuildingDto[]>([]);
  const [pois, setPois] = useState<PoiDto[]>([]);
  const [markers, setMarkers] = useState<MarkerDto[]>([]);
  const markersRef = useRef(markers);
  markersRef.current = markers;
  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [pendingReports, setPendingReports] = useState(0);
  const [currentMarkerId, setCurrentMarkerId] = useState<string | null>(null);
  const currentMarkerIdRef = useRef<string | null>(null);
  currentMarkerIdRef.current = currentMarkerId;
  const [detailsRefreshKey, setDetailsRefreshKey] = useState(0);
  const [mapFocus, setMapFocus] = useState<MapFocus | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>('offline');
  const prevRealtimeRef = useRef<RealtimeStatus>('offline');
  const detailsReturnRef = useRef<'map' | 'notifications'>('map');
  const buildingsReturnRef = useRef<'map' | 'profile'>('map');
  const meId = me?.id ?? null;
  const meRole = me?.role ?? null;
  const meIdRef = useRef<string | null>(null);
  meIdRef.current = meId;

  /* ---------------- Тосты ---------------- */
  const toastSeq = useRef(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const showToast = useCallback((text: string) => {
    const id = ++toastSeq.current;
    setToasts((prev) => [...prev.slice(-2), { id, text }]);
    globalThis.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3800);
  }, []);

  /* ---------------- Эффекты настроек ---------------- */
  useEffect(() => {
    document.documentElement.lang = lang;
    saveLang(lang);
  }, [lang]);

  useEffect(() => {
    saveFilters(filters);
  }, [filters]);

  const updateDraft = useCallback((updater: (prev: MarkerDraft) => MarkerDraft) => {
    setDraft((prev) => {
      const next = updater(prev);
      saveDraft(next);
      return next;
    });
  }, []);

  /* ---------------- Сохранение сессии при ротации токенов ---------------- */
  useEffect(() => {
    return api.session.onAuthChange((auth) => {
      saveAuth(auth);
    });
  }, []);

  /* ---------------- Восстановление сессии ---------------- */
  useEffect(() => {
    let cancelled = false;
    const stored = loadAuth();
    if (!stored) {
      setBooting(false);
      return;
    }
    api.session.restore(stored);
    api.users
      .me()
      .then((user) => {
        if (cancelled) return;
        setMe(user);
        setScreen('map');
      })
      .catch(() => {
        if (cancelled) return;
        api.session.clear();
        saveAuth(null);
        setMe(null);
        setScreen('login');
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /* ---------------- Загрузка данных ---------------- */
  const refreshNotifications = useCallback(async () => {
    if (!api.session.getAuth()) return;
    try {
      const page = await api.notifications.list({ limit: PAGINATION.maxLimit });
      setNotifications(page.items);
    } catch {
      // Уведомления не критичны для карты — тихо игнорируем сетевую ошибку.
    }
  }, []);
  const refreshNotificationsRef = useRef(refreshNotifications);
  refreshNotificationsRef.current = refreshNotifications;

  const refreshPendingReports = useCallback(async () => {
    if (!meId || !isModeratorRole(meRole)) {
      setPendingReports(0);
      return;
    }
    try {
      const page = await api.reports.queue({ status: 'pending', limit: PAGINATION.maxLimit });
      setPendingReports(page.items.length);
    } catch {
      setPendingReports(0);
    }
  }, [meId, meRole]);
  const refreshPendingReportsRef = useRef(refreshPendingReports);
  refreshPendingReportsRef.current = refreshPendingReports;

  const refreshMarkers = useCallback(async () => {
    const query = buildMarkerQuery(filters);
    if (!query) {
      setMarkers([]);
      return;
    }
    try {
      const page = await api.markers.list(query);
      setMarkers(page.items);
    } catch (err) {
      if (api.session.getAuth()) showToast(describeApiError(err, t));
    }
  }, [filters, showToast, t]);
  const refreshMarkersRef = useRef(refreshMarkers);
  refreshMarkersRef.current = refreshMarkers;

  // Корпуса загружаем один раз после входа.
  useEffect(() => {
    if (!meId) {
      setBuildings([]);
      return;
    }
    let cancelled = false;
    api.geo
      .buildings()
      .then((list) => {
        if (!cancelled) setBuildings(list);
      })
      .catch((err: unknown) => {
        if (!cancelled) showToast(describeApiError(err, tRef.current));
      });
    return () => {
      cancelled = true;
    };
  }, [meId, showToast]);

  // Точки интереса кампуса для карты (FR-05).
  useEffect(() => {
    if (!meId) {
      setPois([]);
      return;
    }
    let cancelled = false;
    api.geo
      .pois({ limit: PAGINATION.maxLimit })
      .then((page) => {
        if (!cancelled) setPois(page.items);
      })
      .catch(() => {
        // Без POI карта остаётся рабочей — тихо игнорируем ошибку.
      });
    return () => {
      cancelled = true;
    };
  }, [meId]);

  // Метки перезагружаются при смене фильтров, языка или состава пользователей.
  useEffect(() => {
    if (!meId) {
      setMarkers([]);
      return;
    }
    void refreshMarkers();
  }, [meId, refreshMarkers]);

  // Уведомления и счётчик жалоб при входе / смене роли.
  useEffect(() => {
    if (!meId) {
      setNotifications([]);
      setPendingReports(0);
      return;
    }
    void refreshNotifications();
    void refreshPendingReports();
  }, [meId, meRole, refreshNotifications, refreshPendingReports]);

  // Освежаем ленту при открытии экрана уведомлений.
  useEffect(() => {
    if (meId && screen === 'notifications') void refreshNotifications();
  }, [meId, screen, refreshNotifications]);

  /* ---------------- Realtime (FR-12, FR-15, FR-18) ---------------- */
  useEffect(() => {
    if (!meId) {
      setRealtimeStatus('offline');
      prevRealtimeRef.current = 'offline';
      return;
    }
    const rooms: RealtimeRoom[] = [GLOBAL_ROOM, userRoom(meId)];
    if (currentMarkerId) rooms.push(markerRoom(currentMarkerId));

    const unsubscribe = api.realtime.connect(rooms, {
      onStatus: (status) => {
        const prev = prevRealtimeRef.current;
        prevRealtimeRef.current = status;
        setRealtimeStatus(status);
        if (status === 'online' && (prev === 'reconnecting' || prev === 'offline')) {
          if (prev !== 'offline') showToast(tRef.current('map.realtimeReconnect'));
          void refreshMarkersRef.current();
          void refreshNotificationsRef.current();
        }
      },
      onEvent: (event: RealtimeEventMessage) => {
        const tt = tRef.current;
        switch (event.type) {
          case 'marker.created': {
            const payload = event.payload as RealtimeEventPayloads['marker.created'];
            setMarkers((prev) =>
              prev.some((m) => m.id === payload.id) ? prev : [payload, ...prev],
            );
            // Перезапрашиваем с учётом активных фильтров/радиуса.
            void refreshMarkersRef.current();
            if (payload.author.id !== meIdRef.current) {
              showToast(tt('map.realtimeNewMarker', { text: payload.text }));
            }
            break;
          }
          case 'marker.updated': {
            const payload = event.payload as RealtimeEventPayloads['marker.updated'];
            setMarkers((prev) =>
              prev.map((m) => (m.id === payload.marker.id ? payload.marker : m)),
            );
            if (currentMarkerIdRef.current === payload.marker.id) {
              setDetailsRefreshKey((v) => v + 1);
            }
            break;
          }
          case 'marker.hidden': {
            const payload = event.payload as RealtimeEventPayloads['marker.hidden'];
            setMarkers((prev) => prev.filter((m) => m.id !== payload.marker_id));
            if (currentMarkerIdRef.current === payload.marker_id) {
              setDetailsRefreshKey((v) => v + 1);
            }
            showToast(tt('map.realtimeHidden'));
            void refreshPendingReportsRef.current();
            break;
          }
          case 'marker.resolved': {
            const payload = event.payload as RealtimeEventPayloads['marker.resolved'];
            setMarkers((prev) =>
              prev.map((m) =>
                m.id === payload.marker_id ? { ...m, resolved_at: payload.resolved_at } : m,
              ),
            );
            if (currentMarkerIdRef.current === payload.marker_id) {
              setDetailsRefreshKey((v) => v + 1);
            }
            showToast(tt('map.realtimeResolved'));
            break;
          }
          case 'marker.expired': {
            const payload = event.payload as RealtimeEventPayloads['marker.expired'];
            if (!filtersRef.current.includeExpired) {
              setMarkers((prev) => prev.filter((m) => m.id !== payload.marker_id));
            }
            if (currentMarkerIdRef.current === payload.marker_id) {
              setDetailsRefreshKey((v) => v + 1);
            }
            break;
          }
          case 'marker.likes_updated': {
            const payload = event.payload as RealtimeEventPayloads['marker.likes_updated'];
            setMarkers((prev) =>
              prev.map((m) =>
                m.id === payload.marker_id ? { ...m, likes_count: payload.likes_count } : m,
              ),
            );
            break;
          }
          case 'comment.created': {
            const payload = event.payload as RealtimeEventPayloads['comment.created'];
            setMarkers((prev) =>
              prev.map((m) =>
                m.id === payload.marker_id
                  ? { ...m, comments_count: m.comments_count + 1 }
                  : m,
              ),
            );
            if (currentMarkerIdRef.current === payload.marker_id) {
              setDetailsRefreshKey((v) => v + 1);
            }
            if (payload.author.id !== meIdRef.current) {
              const marker = markersRef.current.find((m) => m.id === payload.marker_id);
              showToast(
                tt('map.realtimeNewComment', {
                  name: payload.author.display_name,
                  text: marker?.text ?? tt('details.title'),
                }),
              );
            }
            break;
          }
          case 'comment.hidden': {
            const payload = event.payload as RealtimeEventPayloads['comment.hidden'];
            if (currentMarkerIdRef.current === payload.marker_id) {
              setDetailsRefreshKey((v) => v + 1);
            }
            void refreshMarkersRef.current();
            break;
          }
          case 'notification.mention': {
            const payload = event.payload as RealtimeEventPayloads['notification.mention'];
            setNotifications((prev) =>
              prev.some((n) => n.id === payload.id) ? prev : [payload, ...prev],
            );
            showToast(
              tt('map.realtimeMention', {
                name: payload.actor?.display_name ?? tt('notif.actor.unknown'),
              }),
            );
            break;
          }
          case 'user.blocked': {
            const payload = event.payload as RealtimeEventPayloads['user.blocked'];
            if (payload.user_id === meIdRef.current) {
              showToast(tt('map.realtimeBlocked'));
            }
            break;
          }
          case 'resync_required': {
            void refreshMarkersRef.current();
            void refreshNotificationsRef.current();
            void refreshPendingReportsRef.current();
            showToast(tt('map.realtimeReconnect'));
            break;
          }
        }
      },
    });
    return () => {
      unsubscribe();
    };
  }, [meId, currentMarkerId, showToast]);

  /* ---------------- Действия аутентификации ---------------- */
  const handleLogin = useCallback(
    async (input: { username: string; password: string }) => {
      const result = await api.auth.login(input);
      saveAuth(result);
      setMe(result.user);
      setScreen('map');
      showToast(tRef.current('auth.loggedIn', { username: result.user.username }));
    },
    [showToast],
  );

  const handleRegister = useCallback(
    async (input: { username: string; password: string; display_name?: string }) => {
      const result = await api.auth.register({
        username: input.username,
        password: input.password,
        ...(input.display_name ? { display_name: input.display_name } : {}),
      });
      saveAuth(result);
      setMe(result.user);
      setScreen('map');
      showToast(tRef.current('auth.registered'));
    },
    [showToast],
  );

  const handleLogout = useCallback(async () => {
    const auth = api.session.getAuth() ?? loadAuth();
    if (auth) {
      try {
        await api.auth.logout(auth.refresh_token);
      } catch {
        // Даже если сервер недоступен, локально завершаем сессию.
      }
    }
    api.session.clear();
    saveAuth(null);
    setMe(null);
    setCurrentMarkerId(null);
    setMarkers([]);
    setNotifications([]);
    setPendingReports(0);
    setRealtimeStatus('offline');
    prevRealtimeRef.current = 'offline';
    setScreen('login');
  }, []);

  const handleMeChange = useCallback(
    (updated: MeDto) => {
      setMe(updated);
      const auth = api.session.getAuth();
      if (auth) saveAuth({ ...auth, user: updated });
      // Смена роли через демо-переключатель меняет доступные данные и очередь жалоб.
      void refreshMarkersRef.current();
      void refreshPendingReportsRef.current();
      void refreshNotificationsRef.current();
    },
    [],
  );

  const changeLang = useCallback((next: Lang) => {
    setLang(next);
  }, []);

  /* ---------------- Навигация ---------------- */
  const openMarker = useCallback((id: string, from: 'map' | 'notifications' = 'map') => {
    detailsReturnRef.current = from;
    setCurrentMarkerId(id);
    setDetailsRefreshKey((v) => v + 1);
    setScreen('details');
  }, []);

  const handleDetailsBack = useCallback(() => {
    setCurrentMarkerId(null);
    setScreen(detailsReturnRef.current);
  }, []);

  const handleDetailsChanged = useCallback(() => {
    setDetailsRefreshKey((v) => v + 1);
    void refreshMarkersRef.current();
    void refreshNotificationsRef.current();
    void refreshPendingReportsRef.current();
  }, []);

  const handleModerationChanged = useCallback(() => {
    void refreshMarkersRef.current();
    void refreshNotificationsRef.current();
    void refreshPendingReportsRef.current();
    setDetailsRefreshKey((v) => v + 1);
  }, []);

  const handleTab = useCallback((tab: 'map' | 'notifications' | 'profile') => {
    setCurrentMarkerId(null);
    setMapFocus(null);
    setScreen(tab);
  }, []);

  const handleChip = useCallback((type: MarkerType | 'all') => {
    setFilters((prev) => ({
      ...prev,
      types:
        type === 'all'
          ? { ...DEFAULT_FILTERS.types }
          : {
              event: type === 'event',
              question: type === 'question',
              incident: type === 'incident',
              announcement: type === 'announcement',
            },
    }));
  }, []);

  const handleLocate = useCallback(() => {
    showToast(tRef.current('map.locateToast'));
    setMapFocus({
      location: CAMPUS_CENTER,
      title: tRef.current('map.mapLabel'),
    });
  }, [showToast]);

  const handleFiltersReset = useCallback(() => {
    setFilters({ ...DEFAULT_FILTERS, types: { ...DEFAULT_FILTERS.types } });
    showToast(tRef.current('filters.resetToast'));
  }, [showToast]);

  const handleFiltersApply = useCallback(() => {
    setScreen('map');
    showToast(tRef.current('filters.appliedToast'));
  }, [showToast]);

  const handlePlaceSelect = useCallback(
    (result: SearchResultDto) => {
      setMapFocus({
        location: result.location,
        title: result.title,
        subtitle: result.subtitle ?? undefined,
      });
      setScreen('map');
      showToast(tRef.current('search.centered', { title: result.title }));
    },
    [showToast],
  );

  const handleBuildingFocus = useCallback((focus: MapFocus) => {
    setMapFocus(focus);
    setScreen('map');
  }, []);

  const handlePublished = useCallback(
    (marker: MarkerDto) => {
      setDraft(emptyDraft());
      clearDraft();
      setMarkers((prev) => (prev.some((m) => m.id === marker.id) ? prev : [marker, ...prev]));
      void refreshMarkersRef.current();
      showToast(tRef.current('add.publishSuccess'));
      openMarker(marker.id, 'map');
    },
    [openMarker, showToast],
  );

  const openNotification = useCallback(
    (notification: NotificationDto) => {
      if (!notification.is_read) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === notification.id ? { ...n, is_read: true } : n)),
        );
        void api.notifications.markRead(notification.id).catch(() => {
          // Локальная отметка остаётся, при следующей загрузке список синхронизируется.
        });
      }
      if (notification.marker_id) openMarker(notification.marker_id, 'notifications');
    },
    [openMarker],
  );

  const handleMarkAllRead = useCallback(() => {
    void api.notifications
      .markAllRead()
      .then(() => {
        setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
        showToast(tRef.current('notif.readAllToast'));
      })
      .catch((err: unknown) => showToast(describeApiError(err, tRef.current)));
  }, [showToast]);

  /* ---------------- Разметка ---------------- */
  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications],
  );

  const tabbar = (active: 'map' | 'notifications' | 'profile'): ReactNode => (
    <TabBar active={active} unreadCount={unreadCount} onTab={handleTab} t={t} />
  );

  const renderScreens = (user: MeDto): ReactNode => {
    switch (screen) {
      case 'search':
        return (
          <SearchScreen
            api={api}
            buildings={buildings}
            lang={lang}
            t={t}
            onBack={() => setScreen('map')}
            onPlaceSelect={handlePlaceSelect}
            onOpenMarker={(id) => openMarker(id, 'map')}
          />
        );
      case 'filters':
        return (
          <FiltersScreen
            filters={filters}
            markers={markers}
            buildings={buildings}
            lang={lang}
            t={t}
            onChange={setFilters}
            onReset={handleFiltersReset}
            onApply={handleFiltersApply}
            onClose={() => setScreen('map')}
            onOpenMarker={(id) => openMarker(id, 'map')}
          />
        );
      case 'add':
        return (
          <AddMarkerScreen
            api={api}
            me={user}
            draft={draft}
            buildings={buildings}
            t={t}
            onDraftChange={updateDraft}
            onClose={() => setScreen('map')}
            onPublished={handlePublished}
            showToast={showToast}
          />
        );
      case 'details':
        if (currentMarkerId) {
          return (
            <DetailsScreen
              api={api}
              markerId={currentMarkerId}
              me={user}
              buildings={buildings}
              lang={lang}
              t={t}
              refreshKey={detailsRefreshKey}
              onBack={handleDetailsBack}
              onChanged={handleDetailsChanged}
              showToast={showToast}
            />
          );
        }
        return renderMap();
      case 'notifications':
        return (
          <NotificationsScreen
            notifications={notifications}
            markers={markers}
            lang={lang}
            t={t}
            tabbar={tabbar('notifications')}
            onOpen={openNotification}
            onMarkAllRead={handleMarkAllRead}
          />
        );
      case 'profile':
        return (
          <ProfileScreen
            api={api}
            me={user}
            lang={lang}
            t={t}
            pendingReports={pendingReports}
            tabbar={tabbar('profile')}
            onMeChange={handleMeChange}
            onLangChange={changeLang}
            onOpenModeration={() => setScreen('moderation')}
            onOpenBuildings={() => {
              buildingsReturnRef.current = 'profile';
              setScreen('buildings');
            }}
            onLogout={() => void handleLogout()}
            showToast={showToast}
          />
        );
      case 'moderation':
        return (
          <ModerationScreen
            api={api}
            me={user}
            lang={lang}
            t={t}
            onBack={() => setScreen('profile')}
            onChanged={handleModerationChanged}
            showToast={showToast}
          />
        );
      case 'buildings':
        return (
          <BuildingsScreen
            api={api}
            buildings={buildings}
            lang={lang}
            t={t}
            onBack={() => setScreen(buildingsReturnRef.current)}
            onFocus={handleBuildingFocus}
            showToast={showToast}
          />
        );
      case 'map':
      case 'login':
      case 'register':
      default:
        return renderMap();
    }
  };

  const renderMap = (): ReactNode => (
    <MapScreen
      markers={markers}
      buildings={buildings}
      pois={pois}
      filters={filters}
      focus={mapFocus}
      realtimeStatus={realtimeStatus}
      lang={lang}
      t={t}
      tabbar={tabbar('map')}
      onSearchOpen={() => setScreen('search')}
      onFiltersOpen={() => setScreen('filters')}
      onBuildingsOpen={() => {
        buildingsReturnRef.current = 'map';
        setScreen('buildings');
      }}
      onAdd={() => setScreen('add')}
      onOpenMarker={(id) => openMarker(id, 'map')}
      onMapClick={(location) => {
        updateDraft((prev) => {
          const errors = { ...prev.errors };
          delete errors.location;
          return { ...prev, location, errors };
        });
        setScreen('add');
      }}
      onChip={handleChip}
      onLocate={handleLocate}
    />
  );

  let content: ReactNode;
  if (booting) {
    content = (
      <div className="screen">
        <div className="empty" role="status">
          <div className="empty__ic">
            <Icon name="clock" size={20} />
          </div>
          {t('common.loading')}
        </div>
      </div>
    );
  } else if (!me) {
    content =
      screen === 'register' ? (
        <RegisterScreen
          t={t}
          lang={lang}
          onLangChange={changeLang}
          onRegister={handleRegister}
          onGoLogin={() => setScreen('login')}
        />
      ) : (
        <LoginScreen
          t={t}
          lang={lang}
          onLangChange={changeLang}
          onLogin={handleLogin}
          onGoRegister={() => setScreen('register')}
        />
      );
  } else {
    content = renderScreens(me);
  }

  return (
    <div className="stage">
      <div className="phone">
        <div className="island" aria-hidden="true" />
        <div className="statusbar" aria-hidden="true">
          <span>9:41</span>
          <span className="statusbar__icons">
            <svg width="17" height="11" viewBox="0 0 17 11" fill="currentColor">
              <rect x="0" y="7" width="3" height="4" rx="1" />
              <rect x="4.6" y="5" width="3" height="6" rx="1" />
              <rect x="9.2" y="2.5" width="3" height="8.5" rx="1" />
              <rect x="13.8" y="0" width="3" height="11" rx="1" />
            </svg>
            <svg width="16" height="11" viewBox="0 0 16 11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d="M1 4.2a10 10 0 0 1 14 0" />
              <path d="M3.6 7a6.4 6.4 0 0 1 8.8 0" />
              <circle cx="8" cy="9.6" r="1" fill="currentColor" stroke="none" />
            </svg>
            <svg width="23" height="11" viewBox="0 0 23 11" fill="none">
              <rect x="0.7" y="0.7" width="19" height="9.6" rx="2.6" stroke="currentColor" strokeOpacity=".4" />
              <rect x="2" y="2" width="15" height="7" rx="1.6" fill="currentColor" />
              <path d="M21.4 3.7v3.6c1.1-.3 1.6-.9 1.6-1.8s-.5-1.5-1.6-1.8z" fill="currentColor" fillOpacity=".5" />
            </svg>
          </span>
        </div>

        <div className="app">
          {content}
          {toasts.length > 0 ? (
            <div className="toasts" aria-live="polite">
              {toasts.map((item) => (
                <div key={item.id} className="toast" role="status">
                  {item.text}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
