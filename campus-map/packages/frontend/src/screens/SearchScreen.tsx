import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PAGINATION,
  SEARCH_POLICY,
  type BuildingDto,
  type MarkerDto,
  type Page,
  type SearchResultDto,
} from '@campus-map/shared';
import type { CampusApi } from '../api/types';
import { Icon, type IconName } from '../components/Icon';
import { MarkerRow, TopBar } from '../components/ui';
import { describeApiError, type Lang, type Translate, type TranslationKey } from '../i18n';
import { buildingCenter, nearestPlaceName } from '../utils/places';

interface SearchScreenProps {
  api: CampusApi;
  buildings: BuildingDto[];
  lang: Lang;
  t: Translate;
  onBack: () => void;
  onPlaceSelect: (result: SearchResultDto) => void;
  onOpenMarker: (id: string) => void;
}

function kindIcon(kind: SearchResultDto['kind']): IconName {
  if (kind === 'room') return 'pin';
  if (kind === 'building') return 'building';
  return 'map';
}

function kindKey(kind: SearchResultDto['kind']): TranslationKey {
  return `search.kind.${kind}` as TranslationKey;
}

export function SearchScreen({
  api,
  buildings,
  lang,
  t,
  onBack,
  onPlaceSelect,
  onOpenMarker,
}: SearchScreenProps) {
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<SearchResultDto[] | null>(null);
  const [markerHits, setMarkerHits] = useState<MarkerDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const requestSeq = useRef(0);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const trimmed = query.trim();
  const q = trimmed.toLowerCase();

  // Подсказки по умолчанию — первые корпуса кампуса (как в прототипе).
  const defaultPlaces = useMemo<SearchResultDto[]>(
    () =>
      buildings.slice(0, 5).map((building) => ({
        kind: 'building',
        id: building.id,
        title: building.name,
        subtitle: building.address,
        location: buildingCenter(building),
        building_id: building.id,
      })),
    [buildings],
  );

  useEffect(() => {
    if (q.length < SEARCH_POLICY.minQueryLength) {
      requestSeq.current += 1;
      setPlaces(null);
      setMarkerHits([]);
      setLoading(false);
      setError(null);
      return;
    }
    const seq = ++requestSeq.current;
    setLoading(true);
    setError(null);
    const timer = setTimeout(() => {
      Promise.all([
        api.geo.search({ q, limit: SEARCH_POLICY.maxResults }),
        api.markers.list({ limit: PAGINATION.maxLimit }),
      ])
        .then(([placePage, markerPage]: [Page<SearchResultDto>, Page<MarkerDto>]) => {
          if (seq !== requestSeq.current) return;
          setPlaces(placePage.items);
          setMarkerHits(
            markerPage.items
              .filter((marker) => marker.status === 'published' && marker.text.toLowerCase().includes(q))
              .slice(0, SEARCH_POLICY.maxResults),
          );
          setLoading(false);
        })
        .catch((err: unknown) => {
          if (seq !== requestSeq.current) return;
          setError(describeApiError(err, t));
          setPlaces([]);
          setMarkerHits([]);
          setLoading(false);
        });
    }, 200);
    return () => clearTimeout(timer);
  }, [api, q, t]);

  const placeRow = (place: SearchResultDto) => (
    <button
      key={`${place.kind}-${place.id}`}
      type="button"
      className="list__row list__row--btn"
      onClick={() => onPlaceSelect(place)}
    >
      <span className="mrow__icon" style={{ background: '#59697c' }}>
        <Icon name={kindIcon(place.kind)} size={16} />
      </span>
      <span className="list__body">
        <span className="list__title">{place.title}</span>
        <span className="list__sub">
          {[t(kindKey(place.kind)), place.subtitle].filter(Boolean).join(' · ')}
        </span>
      </span>
      <span className="list__chev" aria-hidden="true">
        <Icon name="chev-right" size={16} />
      </span>
    </button>
  );

  let content;
  if (!q) {
    content = (
      <>
        <div className="section-title">{t('search.sectionPlaces')}</div>
        <div className="list">{defaultPlaces.map(placeRow)}</div>
      </>
    );
  } else if (q.length < SEARCH_POLICY.minQueryLength) {
    content = (
      <p className="hint" style={{ padding: '10px 2px' }}>
        {t('search.minHint')}
      </p>
    );
  } else if (loading && !places) {
    content = (
      <div className="empty">
        <div className="empty__ic">
          <Icon name="search" size={20} />
        </div>
        {t('search.loading')}
      </div>
    );
  } else if (error) {
    content = (
      <div className="field-error" role="alert" style={{ padding: '10px 2px' }}>
        <Icon name="alert" size={12} />
        <span>{error}</span>
      </div>
    );
  } else {
    const placeItems = places ?? [];
    content = (
      <>
        {placeItems.length === 0 && markerHits.length === 0 ? (
          <div className="empty">
            <div className="empty__ic">
              <Icon name="search" size={20} />
            </div>
            {t('search.nothing')}
            <br />
            {t('search.nothingHint')}
          </div>
        ) : null}
        {placeItems.length > 0 ? (
          <>
            <div className="section-title">{t('search.sectionPlacesFound')}</div>
            <div className="list">{placeItems.map(placeRow)}</div>
          </>
        ) : null}
        {markerHits.length > 0 ? (
          <>
            <div className="section-title">{t('search.sectionMarkers')}</div>
            <div className="list">
              {markerHits.map((marker) => (
                <MarkerRow
                  key={marker.id}
                  marker={marker}
                  place={nearestPlaceName(marker.location, buildings)}
                  lang={lang}
                  t={t}
                  onOpen={onOpenMarker}
                />
              ))}
            </div>
          </>
        ) : null}
      </>
    );
  }

  return (
    <div className="screen">
      <TopBar
        title=""
        t={t}
        onBack={onBack}
        inline={
          <div className="search-input-wrap">
            <span className="search-input-icon" aria-hidden="true">
              <Icon name="search" size={16} />
            </span>
            <input
              ref={inputRef}
              className="input search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('search.placeholder')}
              aria-label={t('search.placeholder')}
              autoComplete="off"
              type="search"
            />
          </div>
        }
        right={
          <button type="button" className="textbtn" onClick={onBack}>
            {t('search.cancel')}
          </button>
        }
      />
      <div className="screen__body">{content}</div>
    </div>
  );
}
