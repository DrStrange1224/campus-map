import { useEffect, useRef, useState, type ReactNode } from 'react';
import L from 'leaflet';
import type { BuildingDto, MarkerDto, PoiDto, PointDto } from '@campus-map/shared';
import { MARKER_META, poiCategoryKey } from '../meta';
import type { Translate } from '../i18n';
import type { MapFocus } from '../types';
import { CAMPUS_CENTER } from '../api/mockData';
import { iconHtml } from './Icon';

const OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
// Второй тип подложки — спутниковые снимки (FR-05: минимум 2 типа подложки).
const SAT_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const SAT_ATTRIBUTION = 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics';

type BaseLayer = 'scheme' | 'satellite';

const CLUSTER_RADIUS_PX = 52;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;',
  );
}

const POI_ICONS: Record<string, Parameters<typeof iconHtml>[0]> = {
  canteen: 'star',
  library: 'building',
  sport: 'locate',
  cafe: 'star',
  entrance: 'pin',
  atm: 'pin',
};

function poiIcon(category: string): L.DivIcon {
  const icon = POI_ICONS[category] ?? 'pin';
  return L.divIcon({
    className: 'leaflet-poi',
    html: `<span class="poi-dot">${iconHtml(icon, 15)}</span>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -12],
  });
}

function pinIcon(type: MarkerDto['type'], isNew: boolean): L.DivIcon {
  const meta = MARKER_META[type];
  return L.divIcon({
    className: `leaflet-pin${isNew ? ' leaflet-pin--new' : ''}`,
    html: `<span class="pin__dot" style="--c:${meta.color}">${iconHtml(meta.icon, 18)}</span>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    popupAnchor: [0, -20],
  });
}

interface CampusMapProps {
  markers: MarkerDto[];
  buildings: BuildingDto[];
  pois: PoiDto[];
  focus: MapFocus | null;
  onMarkerClick: (id: string) => void;
  onMapBackgroundClick?: (location: PointDto) => void;
  t: Translate;
}

/**
 * Основная карта кампуса: OSM-тайлы + Leaflet, метки и контуры корпусов из geo API.
 * Клики по меткам открывают карточку (FR-14), фокус из поиска центрирует карту (FR-06).
 * Поддерживает 2 подложки (схема/спутник) и кластеризацию меток при зуме (FR-05).
 */
export function CampusMap({ markers, buildings, pois, focus, onMarkerClick, onMapBackgroundClick, t }: CampusMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const buildingLayerRef = useRef<L.LayerGroup | null>(null);
  const poiLayerRef = useRef<L.LayerGroup | null>(null);
  const schemeLayerRef = useRef<L.TileLayer | null>(null);
  const satelliteLayerRef = useRef<L.TileLayer | null>(null);
  const markersRef = useRef<MarkerDto[]>(markers);
  const renderMarkersRef = useRef<(() => void) | null>(null);
  const clickRef = useRef(onMarkerClick);
  const backgroundClickRef = useRef(onMapBackgroundClick);
  const tRef = useRef(t);
  const [baseLayer, setBaseLayer] = useState<BaseLayer>('scheme');
  clickRef.current = onMarkerClick;
  backgroundClickRef.current = onMapBackgroundClick;
  markersRef.current = markers;
  tRef.current = t;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, {
      center: [CAMPUS_CENTER.lat, CAMPUS_CENTER.lon],
      zoom: 16,
      minZoom: 13,
      maxZoom: 19,
      zoomControl: false,
      attributionControl: true,
    });
    L.control.zoom({ position: 'topright' }).addTo(map);
    schemeLayerRef.current = L.tileLayer(OSM_URL, { maxZoom: 19, attribution: OSM_ATTRIBUTION });
    satelliteLayerRef.current = L.tileLayer(SAT_URL, {
      maxZoom: 19,
      attribution: SAT_ATTRIBUTION,
    });
    markerLayerRef.current = L.layerGroup().addTo(map);
    poiLayerRef.current = L.layerGroup().addTo(map);
    buildingLayerRef.current = L.layerGroup().addTo(map);
    map.on('click', (event: L.LeafletMouseEvent) => {
      backgroundClickRef.current?.({
        lat: Math.round(event.latlng.lat * 1e6) / 1e6,
        lon: Math.round(event.latlng.lng * 1e6) / 1e6,
      });
    });
    mapRef.current = map;

    // Кластеризация: группируем метки, чьи пины ближе CLUSTER_RADIUS_PX на текущем зуме.
    const renderMarkers = () => {
      const layer = markerLayerRef.current;
      if (!layer) return;
      layer.clearLayers();
      const now = Date.now();
      const zoom = map.getZoom();
      interface Group {
        point: L.Point;
        latlngs: L.LatLng[];
        items: MarkerDto[];
      }
      const groups: Group[] = [];
      for (const marker of markersRef.current) {
        if (marker.status === 'deleted') continue;
        const latlng = L.latLng(marker.location.lat, marker.location.lon);
        const point = map.latLngToLayerPoint(latlng);
        let target: Group | undefined;
        for (const group of groups) {
          if (group.point.distanceTo(point) <= CLUSTER_RADIUS_PX) {
            target = group;
            break;
          }
        }
        if (target) {
          target.items.push(marker);
          target.latlngs.push(latlng);
        } else {
          groups.push({ point, latlngs: [latlng], items: [marker] });
        }
      }

      for (const group of groups) {
        if (group.items.length === 1) {
          const marker = group.items[0]!;
          const isNew = now - Date.parse(marker.created_at) < 8000;
          const leafletMarker = L.marker([marker.location.lat, marker.location.lon], {
            icon: pinIcon(marker.type, isNew),
            keyboard: true,
            title: marker.text,
            alt: marker.text,
            riseOnHover: true,
          });
          leafletMarker.on('click', (event) => {
            L.DomEvent.stopPropagation(event);
            clickRef.current(marker.id);
          });
          leafletMarker.addTo(layer);
          continue;
        }
        const count = group.items.length;
        const bounds = L.latLngBounds(group.latlngs);
        const label = tRef.current('map.clusterAria', { count });
        const icon = L.divIcon({
          className: 'leaflet-cluster',
          html: `<span class="cluster" role="img" aria-label="${escapeHtml(label)}">${count}</span>`,
          iconSize: [44, 44],
          iconAnchor: [22, 22],
        });
        const clusterMarker = L.marker(bounds.getCenter(), {
          icon,
          keyboard: true,
          title: label,
          alt: label,
          zIndexOffset: 500,
        });
        clusterMarker.on('click', (event) => {
          L.DomEvent.stopPropagation(event);
          if (zoom >= 18) {
            // На максимальном приближении показываем список меток кластера первой.
            const first = group.items[0];
            if (first) clickRef.current(first.id);
          } else {
            map.fitBounds(bounds, { padding: [48, 48], maxZoom: Math.min(19, zoom + 3), animate: true });
          }
        });
        clusterMarker.addTo(layer);
      }
    };
    renderMarkersRef.current = renderMarkers;
    map.on('zoomend', renderMarkers);
    renderMarkers();

    const invalidate = () => map.invalidateSize({ animate: false });
    const raf = requestAnimationFrame(invalidate);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(invalidate) : null;
    observer?.observe(container);

    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      map.off('zoomend', renderMarkers);
      map.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
      poiLayerRef.current = null;
      buildingLayerRef.current = null;
      schemeLayerRef.current = null;
      satelliteLayerRef.current = null;
      renderMarkersRef.current = null;
    };
  }, []);

  // Переключение подложки: схема (OSM) или спутник (FR-05).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const active = baseLayer === 'satellite' ? satelliteLayerRef.current : schemeLayerRef.current;
    const inactive = baseLayer === 'satellite' ? schemeLayerRef.current : satelliteLayerRef.current;
    if (inactive && map.hasLayer(inactive)) map.removeLayer(inactive);
    if (active && !map.hasLayer(active)) active.addTo(map);
    active?.bringToBack();
  }, [baseLayer]);

  useEffect(() => {
    const layer = buildingLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    for (const building of buildings) {
      const rings = building.outline.coordinates;
      if (!rings || rings.length === 0) continue;
      const outer = rings[0];
      if (!outer || outer.length < 3) continue;
      const latLngs = outer.map(([lon, lat]) => [lat ?? 0, lon ?? 0] as [number, number]);
      const noPlan = building.floors_count === 0;
      const label = noPlan
        ? `${building.name} · ${t('buildings.planUnavailable')}`
        : building.name;
      const polygon = L.polygon(latLngs, {
        color: '#64748b',
        weight: 1.5,
        fillColor: '#dbe4ee',
        fillOpacity: 0.45,
        interactive: true,
        bubblingMouseEvents: false,
      }).addTo(layer);
      // Контур корпуса с подписью; для зданий без плана — пометка «план недоступен» (FR-20).
      polygon.bindTooltip(escapeHtml(label), { sticky: true, direction: 'top' });
    }
  }, [buildings, t]);

  // Перерисовываем маркеры/кластеры при изменении списка или языка (aria-подписи кластеров).
  useEffect(() => {
    renderMarkersRef.current?.();
  }, [markers, t]);

  // Точки интереса кампуса (FR-05): отдельный слой с подписями и категорией.
  useEffect(() => {
    const layer = poiLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    for (const poi of pois) {
      const marker = L.marker([poi.location.lat, poi.location.lon], {
        icon: poiIcon(poi.category),
        keyboard: true,
        title: poi.name,
        alt: poi.name,
        zIndexOffset: 200,
        riseOnHover: true,
      });
      const category = escapeHtml(t(poiCategoryKey(poi.category)));
      marker.bindPopup(
        `<div class="leaflet-popup-card"><b>${escapeHtml(poi.name)}</b><span>${category}</span></div>`,
      );
      marker.addTo(layer);
    }
  }, [pois, t]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus) return;
    map.flyTo([focus.location.lat, focus.location.lon], 18, { duration: 0.6 });
    const content =
      `<div class="leaflet-popup-card"><b>${escapeHtml(focus.title)}</b>` +
      (focus.subtitle ? `<span>${escapeHtml(focus.subtitle)}</span>` : '') +
      `</div>`;
    L.popup({ closeButton: true, autoPan: true })
      .setLatLng([focus.location.lat, focus.location.lon])
      .setContent(content)
      .openOn(map);
  }, [focus]);

  return (
    <div className="map-wrap">
      <div ref={containerRef} className="leaflet-host" role="region" aria-label={t('map.mapLabel')} />
      <div className="map-layers" role="group" aria-label={t('map.layersLabel')}>
        <button
          type="button"
          className={baseLayer === 'scheme' ? 'is-active' : ''}
          aria-pressed={baseLayer === 'scheme'}
          onClick={() => setBaseLayer('scheme')}
        >
          {t('map.layerScheme')}
        </button>
        <button
          type="button"
          className={baseLayer === 'satellite' ? 'is-active' : ''}
          aria-pressed={baseLayer === 'satellite'}
          onClick={() => setBaseLayer('satellite')}
        >
          {t('map.layerSatellite')}
        </button>
      </div>
    </div>
  );
}

interface LocationPickerProps {
  value: PointDto | null;
  onChange: (location: PointDto) => void;
  hint: ReactNode;
  t: Translate;
}

/** Карта выбора точки для новой метки: клик по карте ставит пин. */
export function LocationPicker({ value, onChange, hint, t }: LocationPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const map = L.map(container, {
      center: [CAMPUS_CENTER.lat, CAMPUS_CENTER.lon],
      zoom: 16,
      minZoom: 13,
      maxZoom: 19,
      attributionControl: true,
    });
    L.tileLayer(OSM_URL, { maxZoom: 19, attribution: OSM_ATTRIBUTION }).addTo(map);
    map.on('click', (event: L.LeafletMouseEvent) => {
      onChangeRef.current({
        lat: Math.round(event.latlng.lat * 1e6) / 1e6,
        lon: Math.round(event.latlng.lng * 1e6) / 1e6,
      });
    });
    mapRef.current = map;
    const invalidate = () => map.invalidateSize({ animate: false });
    const raf = requestAnimationFrame(invalidate);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(invalidate) : null;
    observer?.observe(container);
    return () => {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!value) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    const icon = L.divIcon({
      className: 'leaflet-drop-pin',
      html: `<span class="drop-pin">${iconHtml('pin', 36, 2)}</span>`,
      iconSize: [44, 44],
      iconAnchor: [22, 42],
    });
    if (!markerRef.current) {
      markerRef.current = L.marker([value.lat, value.lon], { icon, interactive: false, keyboard: false }).addTo(map);
    } else {
      markerRef.current.setLatLng([value.lat, value.lon]);
      markerRef.current.setIcon(icon);
    }
  }, [value]);

  return (
    <div className="pickmap">
      <div ref={containerRef} className="pickmap__map" role="application" aria-label={t('add.locationAria')} />
      <div className="pickmap__hint">{hint}</div>
    </div>
  );
}

interface MiniMapProps {
  location: PointDto;
  type: MarkerDto['type'];
  ariaLabel: string;
}

/** Мини-карта в карточке метки (неинтерактивная, OSM + Leaflet). */
export function MiniMap({ location, type, ariaLabel }: MiniMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const map = L.map(container, {
      center: [location.lat, location.lon],
      zoom: 17,
      zoomControl: false,
      attributionControl: true,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      touchZoom: false,
      zoomSnap: 0.5,
    });
    L.tileLayer(OSM_URL, { maxZoom: 19, attribution: OSM_ATTRIBUTION }).addTo(map);
    L.marker([location.lat, location.lon], {
      icon: pinIcon(type, false),
      interactive: false,
      keyboard: false,
    }).addTo(map);
    const invalidate = () => map.invalidateSize({ animate: false });
    const raf = requestAnimationFrame(invalidate);
    return () => {
      cancelAnimationFrame(raf);
      map.remove();
    };
  }, [location.lat, location.lon, type]);

  return (
    <div className="minimap" role="img" aria-label={ariaLabel}>
      <div ref={containerRef} className="minimap__canvas" />
    </div>
  );
}
