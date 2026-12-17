import type { BuildingDto, MarkerDto, MarkerRadiusM, SortOrder } from '@campus-map/shared';
import { MARKER_RADIUS_OPTIONS, SORT_ORDERS } from '@campus-map/shared';
import { Icon } from '../components/Icon';
import { MarkerRow, TopBar } from '../components/ui';
import { TYPE_KEYS, typeLabelKey } from '../meta';
import type { Lang, Translate, TranslationKey } from '../i18n';
import type { MapFilters, TimePeriod } from '../types';
import { nearestPlaceName } from '../utils/places';

interface FiltersScreenProps {
  filters: MapFilters;
  markers: MarkerDto[];
  buildings: BuildingDto[];
  lang: Lang;
  t: Translate;
  onChange: (next: MapFilters) => void;
  onReset: () => void;
  onApply: () => void;
  onClose: () => void;
  onOpenMarker: (id: string) => void;
}

const TIME_PERIODS: readonly TimePeriod[] = ['all', '1h', '6h', '1d'];

export function FiltersScreen({
  filters,
  markers,
  buildings,
  lang,
  t,
  onChange,
  onReset,
  onApply,
  onClose,
  onOpenMarker,
}: FiltersScreenProps) {
  const radiusIndex = Math.max(0, MARKER_RADIUS_OPTIONS.indexOf(filters.radius));
  const preview = markers.slice(0, 5);
  const radiusLabel = t(`filters.radius.${filters.radius}` as TranslationKey);

  const setType = (type: (typeof TYPE_KEYS)[number]) => {
    onChange({ ...filters, types: { ...filters.types, [type]: !filters.types[type] } });
  };

  return (
    <div className="screen">
      <TopBar
        title={t('filters.title')}
        t={t}
        onBack={onClose}
        close
        right={
          <button type="button" className="textbtn" onClick={onReset}>
            {t('common.reset')}
          </button>
        }
      />
      <div className="screen__body">
        <div className="section-title">{t('filters.categories')}</div>
        <div className="filter-options">
          {TYPE_KEYS.map((type) => {
            const active = filters.types[type];
            return (
              <button
                key={type}
                type="button"
                className={`opt${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => setType(type)}
              >
                <span className="opt__mark" aria-hidden="true">
                  {active ? <Icon name="check" size={11} stroke={3} /> : null}
                </span>
                {t(typeLabelKey(type))}
              </button>
            );
          })}
        </div>

        <div className="section-title">{t('filters.period')}</div>
        <div className="chips chips--inline" role="group" aria-label={t('filters.period')}>
          {TIME_PERIODS.map((period) => (
            <button
              key={period}
              type="button"
              className={`chip${filters.time === period ? ' is-active' : ''}`}
              aria-pressed={filters.time === period}
              onClick={() => onChange({ ...filters, time: period })}
            >
              {t(`filters.time.${period}` as TranslationKey)}
            </button>
          ))}
        </div>

        <div className="section-title">
          {t('filters.radius', { radius: radiusLabel })}
        </div>
        <input
          type="range"
          className="range"
          min={0}
          max={2}
          step={1}
          value={radiusIndex}
          aria-label={t('filters.radiusAria')}
          aria-valuetext={radiusLabel}
          onChange={(e) => {
            const nextRadius = MARKER_RADIUS_OPTIONS[Number(e.target.value)] ?? 300;
            onChange({ ...filters, radius: nextRadius as MarkerRadiusM });
          }}
        />
        <div className="range-labels" aria-hidden="true">
          <span>{t('filters.radius.100')}</span>
          <span>{t('filters.radius.300')}</span>
          <span>{t('filters.radius.1000')}</span>
        </div>

        <div className="section-title">{t('filters.sort')}</div>
        <select
          className="select"
          aria-label={t('filters.sort')}
          value={filters.sort}
          onChange={(e) => onChange({ ...filters, sort: e.target.value as SortOrder })}
        >
          {SORT_ORDERS.map((order) => (
            <option key={order} value={order}>
              {t(`filters.sort.${order}` as TranslationKey)}
            </option>
          ))}
        </select>

        <div className="section-title">{t('filters.archive')}</div>
        <div className="list">
          <div className="list__row">
            <div className="list__body">
              <div className="list__title">{t('filters.archive')}</div>
              <div className="list__sub">{t('filters.archiveHint')}</div>
            </div>
            <button
              type="button"
              className={`switch${filters.includeExpired ? ' is-on' : ''}`}
              role="switch"
              aria-checked={filters.includeExpired}
              aria-label={t('filters.archive')}
              onClick={() => onChange({ ...filters, includeExpired: !filters.includeExpired })}
            />
          </div>
        </div>

        <div className="results-head">
          <b>{t('filters.found')}</b>
          <span>{markers.length}</span>
        </div>
        <div className="list">
          {preview.length > 0 ? (
            preview.map((marker) => (
              <MarkerRow
                key={marker.id}
                marker={marker}
                place={nearestPlaceName(marker.location, buildings)}
                lang={lang}
                t={t}
                onOpen={onOpenMarker}
              />
            ))
          ) : (
            <div className="empty">{t('filters.empty')}</div>
          )}
        </div>
        <p className="hint">{t('filters.hint')}</p>
      </div>
      <div className="screen__footer">
        <button type="button" className="btn btn--secondary" onClick={onClose}>
          {t('common.close')}
        </button>
        <button type="button" className="btn btn--primary" onClick={onApply}>
          {t('filters.apply')}
        </button>
      </div>
    </div>
  );
}
