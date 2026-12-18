import { useMemo, useState, type ReactNode } from 'react';
import type { BuildingDto, MarkerDto, MarkerType, PoiDto } from '@campus-map/shared';
import { Icon } from '../components/Icon';
import { CampusMap } from '../components/LeafletMaps';
import { MarkerRow } from '../components/ui';
import { TYPE_KEYS, typePluralKey } from '../meta';
import type { Lang, Translate, TranslationKey } from '../i18n';
import type { MapFilters, MapFocus } from '../types';
import { activeFiltersCount, allTypes } from '../types';
import type { RealtimeStatus } from '../api/types';
import { nearestPlaceName } from '../utils/places';

interface MapScreenProps {
  markers: MarkerDto[];
  buildings: BuildingDto[];
  pois: PoiDto[];
  filters: MapFilters;
  focus: MapFocus | null;
  realtimeStatus: RealtimeStatus;
  lang: Lang;
  t: Translate;
  tabbar?: ReactNode;
  onSearchOpen: () => void;
  onFiltersOpen: () => void;
  onBuildingsOpen: () => void;
  onAdd: () => void;
  onOpenMarker: (id: string) => void;
  onMapClick: (location: { lat: number; lon: number }) => void;
  onChip: (type: MarkerType | 'all') => void;
  onLocate: () => void;
}

const STATUS_KEYS: Record<RealtimeStatus, TranslationKey> = {
  online: 'map.live',
  connecting: 'map.connecting',
  reconnecting: 'map.reconnecting',
  offline: 'map.offline',
};

export function MapScreen({
  markers,
  buildings,
  pois,
  filters,
  focus,
  realtimeStatus,
  lang,
  t,
  tabbar,
  onSearchOpen,
  onFiltersOpen,
  onBuildingsOpen,
  onAdd,
  onOpenMarker,
  onMapClick,
  onChip,
  onLocate,
}: MapScreenProps) {
  const [sheetOpen, setSheetOpen] = useState(false);

  const selected = TYPE_KEYS.filter((type) => filters.types[type]);
  const activeType: MarkerType | 'all' | null = allTypes(filters)
    ? 'all'
    : selected.length === 1
      ? selected[0]!
      : null;
  const filterCount = activeFiltersCount(filters);

  const nearby = useMemo(
    () =>
      [...markers].sort((a, b) => {
        const da = a.distance_m ?? Number.POSITIVE_INFINITY;
        const db = b.distance_m ?? Number.POSITIVE_INFINITY;
        return da - db;
      }),
    [markers],
  );

  const placeCache = useMemo(() => {
    const cache = new Map<string, string>();
    for (const marker of markers) {
      cache.set(marker.id, nearestPlaceName(marker.location, buildings));
    }
    return cache;
  }, [markers, buildings]);

  const chips: Array<{ id: MarkerType | 'all'; label: string }> = [
    { id: 'all', label: t('map.nearbyAll') },
    ...TYPE_KEYS.map((type) => ({ id: type, label: t(typePluralKey(type)) })),
  ];

  const radiusLabel = t(`filters.radius.${filters.radius}` as TranslationKey);

  return (
    <div className="screen">
      <header className="topbar">
        <button type="button" className="search-pill" onClick={onSearchOpen}>
          <Icon name="search" size={17} />
          <span>{t('map.searchPlaceholder')}</span>
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onBuildingsOpen}
          aria-label={t('map.buildings')}
          title={t('map.buildings')}
        >
          <Icon name="building" size={20} />
        </button>
        <button
          type="button"
          className={`icon-btn${filterCount ? ' icon-btn--badge' : ''}`}
          onClick={onFiltersOpen}
          aria-label={t('map.filters')}
          title={t('map.filters')}
        >
          <Icon name="sliders" size={20} />
          {filterCount ? <span className="sr-only">{filterCount}</span> : null}
        </button>
      </header>

      <div className="chips" role="group" aria-label={t('filters.categories')}>
        {chips.map((chip) => (
          <button
            key={chip.id}
            type="button"
            className={`chip${activeType === chip.id ? ' is-active' : ''}`}
            aria-pressed={activeType === chip.id}
            onClick={() => onChip(chip.id)}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <div className={`map-area${sheetOpen ? ' is-open' : ''}`}>
        <div className="map-canvas">
          <CampusMap
            markers={markers}
            buildings={buildings}
            pois={pois}
            focus={focus}
            onMarkerClick={onOpenMarker}
            onMapBackgroundClick={(location) => {
              setSheetOpen(false);
              onMapClick(location);
            }}
            t={t}
          />
        </div>

        <div className={`live live--${realtimeStatus}`} role="status">
          <span className="live__dot" aria-hidden="true" />
          {t(STATUS_KEYS[realtimeStatus])}
        </div>

        <div className="map-controls">
          <button type="button" className="round-btn" onClick={onLocate} aria-label={t('map.locate')} title={t('map.locate')}>
            <Icon name="locate" size={20} />
          </button>
          <button type="button" className="fab" onClick={onAdd} aria-label={t('map.addMarker')} title={t('map.addMarker')}>
            <Icon name="plus" size={24} />
          </button>
        </div>

        <section className={`sheet${sheetOpen ? ' is-open' : ''}`} aria-label={t('map.nearbyTitle')}>
          <button
            type="button"
            className="sheet__handle"
            onClick={() => setSheetOpen((v) => !v)}
            aria-expanded={sheetOpen}
            aria-label={sheetOpen ? t('common.close') : t('map.nearbyTitle')}
          />
          <div className="sheet__head">
            <div>
              <h3>{t('map.nearbyTitle')}</h3>
              <p>{t('map.nearbySubtitle', { count: markers.length, radius: radiusLabel })}</p>
            </div>
            <button type="button" className="textbtn" onClick={onFiltersOpen}>
              {t('map.nearbyAll')}
            </button>
          </div>
          <div className="sheet__list">
            {nearby.length > 0 ? (
              nearby.map((marker) => (
                <MarkerRow
                  key={marker.id}
                  marker={marker}
                  place={placeCache.get(marker.id) ?? ''}
                  lang={lang}
                  t={t}
                  onOpen={onOpenMarker}
                />
              ))
            ) : (
              <div className="empty">
                <div className="empty__ic">
                  <Icon name="search" size={20} />
                </div>
                {t('map.empty')}
                <br />
                {t('map.emptyHint')}
              </div>
            )}
          </div>
        </section>
      </div>
      {tabbar}
    </div>
  );
}
