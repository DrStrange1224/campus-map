import { useRef, useState } from 'react';
import type { BuildingDto, FloorDto, RoomDto } from '@campus-map/shared';
import type { CampusApi } from '../api/types';
import { Icon } from '../components/Icon';
import { TopBar } from '../components/ui';
import { describeApiError, type Lang, type Translate } from '../i18n';
import type { MapFocus } from '../types';
import { buildingCenter } from '../utils/places';

interface BuildingsScreenProps {
  api: CampusApi;
  buildings: BuildingDto[];
  lang: Lang;
  t: Translate;
  onBack: () => void;
  onFocus: (focus: MapFocus) => void;
  showToast: (text: string) => void;
}

/** Корпуса, планы этажей и аудитории; переключение этажей без перерисовки карты (FR-20, FR-06). */
export function BuildingsScreen({
  api,
  buildings,
  lang,
  t,
  onBack,
  onFocus,
  showToast,
}: BuildingsScreenProps) {
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [floors, setFloors] = useState<FloorDto[] | null>(null);
  const [floorsLoading, setFloorsLoading] = useState(false);
  const [floorsError, setFloorsError] = useState<string | null>(null);
  const [selectedFloorId, setSelectedFloorId] = useState<string | null>(null);
  const [rooms, setRooms] = useState<RoomDto[] | null>(null);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [roomsError, setRoomsError] = useState<string | null>(null);

  const floorsCache = useRef(new Map<string, FloorDto[]>());
  const roomsCache = useRef(new Map<string, RoomDto[]>());
  const floorsSeq = useRef(0);
  const roomsSeq = useRef(0);

  const selectedBuilding = buildings.find((b) => b.id === selectedBuildingId) ?? null;
  const selectedFloor = floors?.find((f) => f.id === selectedFloorId) ?? null;

  const selectFloor = async (floorId: string) => {
    setSelectedFloorId(floorId);
    setRooms(null);
    setRoomsError(null);
    setRoomsLoading(true);
    const seq = ++roomsSeq.current;
    try {
      const cached = roomsCache.current.get(floorId);
      const list = cached ?? (await api.geo.rooms(floorId));
      roomsCache.current.set(floorId, list);
      if (seq !== roomsSeq.current) return;
      setRooms(list);
    } catch (err) {
      if (seq !== roomsSeq.current) return;
      setRooms([]);
      setRoomsError(describeApiError(err, t));
    } finally {
      if (seq === roomsSeq.current) setRoomsLoading(false);
    }
  };

  const selectBuilding = async (buildingId: string) => {
    roomsSeq.current += 1;
    setSelectedBuildingId(buildingId);
    setFloors(null);
    setFloorsError(null);
    setSelectedFloorId(null);
    setRooms(null);
    setRoomsError(null);
    setRoomsLoading(false);
    setFloorsLoading(true);
    const seq = ++floorsSeq.current;
    try {
      const cached = floorsCache.current.get(buildingId);
      const list = cached ?? (await api.geo.floors(buildingId));
      floorsCache.current.set(buildingId, list);
      if (seq !== floorsSeq.current) return;
      setFloors(list);
      const first = list[0];
      if (first) void selectFloor(first.id);
    } catch (err) {
      if (seq !== floorsSeq.current) return;
      setFloors([]);
      setFloorsError(describeApiError(err, t));
    } finally {
      if (seq === floorsSeq.current) setFloorsLoading(false);
    }
  };

  const focusBuilding = (building: BuildingDto) => {
    onFocus({ location: buildingCenter(building), title: building.name, subtitle: building.address });
    showToast(t('buildings.focusToast', { title: building.name }));
  };

  const focusRoom = (room: RoomDto, building: BuildingDto) => {
    const title = `${room.number} · ${room.name}`;
    onFocus({ location: room.location, title, subtitle: building.name });
    showToast(t('buildings.focusToast', { title }));
  };

  return (
    <div className="screen">
      <TopBar title={t('buildings.title')} t={t} onBack={onBack} />
      <div className="screen__body" lang={lang}>
        {buildings.length === 0 ? (
          <div className="empty">
            <div className="empty__ic">
              <Icon name="building" size={20} />
            </div>
            {t('buildings.loading')}
          </div>
        ) : (
          <>
            <p className="hint buildings-hint">{t('buildings.selectHint')}</p>
            <div className="section-title">{t('buildings.selectBuilding')}</div>
            <div className="list">
              {buildings.map((building) => {
                const active = building.id === selectedBuildingId;
                return (
                  <button
                    key={building.id}
                    type="button"
                    className={`list__row list__row--btn building-row${active ? ' is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => void selectBuilding(building.id)}
                  >
                    <span
                      className="mrow__icon"
                      style={{ background: active ? '#161b22' : '#59697c' }}
                      aria-hidden="true"
                    >
                      <Icon name="building" size={16} />
                    </span>
                    <span className="list__body">
                      <span className="list__title">{building.name}</span>
                      <span className="list__sub">{building.address}</span>
                    </span>
                    <span className="list__chev" aria-hidden="true">
                      <Icon name={active ? 'check' : 'chev-right'} size={16} />
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedBuilding ? (
              <>
                <div className="section-title">{t('buildings.floorsTitle')}</div>
                {floorsError ? (
                  <div className="field-error" role="alert">
                    <Icon name="alert" size={12} />
                    <span>{floorsError}</span>
                  </div>
                ) : null}
                {floorsLoading ? (
                  <p className="hint">{t('common.loading')}</p>
                ) : floors && floors.length === 0 ? (
                  <>
                    <div className="floorplan">
                      <div
                        className="floorplan__fallback"
                        role="img"
                        aria-label={`${selectedBuilding.name}: ${t('buildings.planUnavailable')}`}
                      >
                        <span className="floorplan__fallback-ic" aria-hidden="true">
                          <Icon name="building" size={24} />
                        </span>
                        <span>{t('buildings.planUnavailable')}</span>
                      </div>
                    </div>
                    <p className="hint">{t('buildings.noFloors')}</p>
                  </>
                ) : floors ? (
                  <div className="seg floor-seg" role="group" aria-label={t('buildings.floorsTitle')}>
                    {floors.map((floor) => {
                      const active = floor.id === selectedFloorId;
                      return (
                        <button
                          key={floor.id}
                          type="button"
                          className={active ? 'is-active' : ''}
                          aria-pressed={active}
                          onClick={() => void selectFloor(floor.id)}
                        >
                          {t('buildings.floorLabel', { level: floor.level })}
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {selectedFloor ? (
                  <div className="floorplan">
                    {selectedFloor.plan_url ? (
                      <img
                        className="floorplan__img"
                        src={selectedFloor.plan_url}
                        alt={t('buildings.planAria', {
                          building: selectedBuilding.name,
                          level: selectedFloor.level,
                        })}
                      />
                    ) : (
                      <div
                        className="floorplan__fallback"
                        role="img"
                        aria-label={t('buildings.planAria', {
                          building: selectedBuilding.name,
                          level: selectedFloor.level,
                        })}
                      >
                        <span className="floorplan__fallback-ic" aria-hidden="true">
                          <Icon name="building" size={24} />
                        </span>
                        <span>{t('buildings.planUnavailable')}</span>
                      </div>
                    )}
                  </div>
                ) : null}

                {selectedFloor ? (
                  <>
                    <div className="section-title">{t('buildings.roomsTitle')}</div>
                    {roomsError ? (
                      <div className="field-error" role="alert">
                        <Icon name="alert" size={12} />
                        <span>{roomsError}</span>
                      </div>
                    ) : null}
                    {roomsLoading && !rooms ? (
                      <p className="hint">{t('common.loading')}</p>
                    ) : rooms && rooms.length === 0 ? (
                      <p className="hint">{t('buildings.roomsEmpty')}</p>
                    ) : rooms ? (
                      <div className="list">
                        {rooms.map((room) => (
                          <button
                            key={room.id}
                            type="button"
                            className="list__row list__row--btn room-row"
                            onClick={() => focusRoom(room, selectedBuilding)}
                          >
                            <span className="room-row__num">{room.number}</span>
                            <span className="list__body">
                              <span className="list__title">{room.name}</span>
                            </span>
                            <span className="room-row__pin" aria-hidden="true">
                              <Icon name="pin" size={16} />
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </>
                ) : null}

                <div className="buildings-actions">
                  <button
                    type="button"
                    className="btn btn--secondary"
                    onClick={() => focusBuilding(selectedBuilding)}
                  >
                    <Icon name="map" size={16} />
                    {t('buildings.focusOnMap')}
                  </button>
                </div>
              </>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
