import type {
  BuildingDto,
  CommentDto,
  ContentStatus,
  FloorDto,
  MarkerDto,
  MarkerPhotoDto,
  MarkerType,
  MeDto,
  ModerationActionDto,
  NotificationDto,
  PoiDto,
  PointDto,
  ReportDto,
  ReportReason,
  ReportTargetType,
  Role,
  RoomDto,
  SearchResultDto,
  UserBriefDto,
} from '@campus-map/shared';

/** Центр кампуса для mock-данных (используется как «моё местоположение» в демо). */
export const CAMPUS_CENTER: PointDto = { lat: 55.9305, lon: 37.789 };

export const MOCK_IDS = {
  users: {
    me: '11111111-1111-4111-8111-111111111111',
    anna: '11111111-1111-4111-8111-111111111112',
    petya: '11111111-1111-4111-8111-111111111113',
    moderator: '11111111-1111-4111-8111-111111111114',
    dean: '11111111-1111-4111-8111-111111111115',
  },
  buildings: {
    a: 'b0000000-0000-4000-8000-000000000001',
    b: 'b0000000-0000-4000-8000-000000000002',
    library: 'b0000000-0000-4000-8000-000000000003',
    canteen: 'b0000000-0000-4000-8000-000000000004',
    dorm: 'b0000000-0000-4000-8000-000000000005',
    stadium: 'b0000000-0000-4000-8000-000000000006',
  },
  markers: {
    concert: 'c0000000-0000-4000-8000-000000000001',
    schedule: 'c0000000-0000-4000-8000-000000000002',
    glass: 'c0000000-0000-4000-8000-000000000003',
    libraryHours: 'c0000000-0000-4000-8000-000000000004',
    studyGroup: 'c0000000-0000-4000-8000-000000000005',
    textbooks: 'c0000000-0000-4000-8000-000000000006',
    bikeBarrier: 'c0000000-0000-4000-8000-000000000007',
    movieNight: 'c0000000-0000-4000-8000-000000000008',
    archived: 'c0000000-0000-4000-8000-000000000009',
  },
} as const;

export interface MockUserRecord {
  user: MeDto;
  password: string;
  blocked: boolean;
  failedAttempts: number;
  lockedUntil: number | null;
}

export interface MockMarkerRecord {
  id: string;
  type: MarkerType;
  text: string;
  location: PointDto;
  status: ContentStatus;
  authorId: string;
  photos: MarkerPhotoDto[];
  event_starts_at: string | null;
  question_deadline: string | null;
  incident_is_dangerous: boolean | null;
  resolved_at: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
  baseLikes: number;
  likedBy: Set<string>;
}

export interface MockSeed {
  users: Record<string, MockUserRecord>;
  usernames: Map<string, string>;
  markers: MockMarkerRecord[];
  comments: CommentDto[];
  notifications: NotificationDto[];
  reports: ReportDto[];
  moderationActions: ModerationActionDto[];
  buildings: BuildingDto[];
  buildingLocations: Map<string, PointDto>;
  floors: FloorDto[];
  rooms: RoomDto[];
  pois: PoiDto[];
  searchIndex: SearchResultDto[];
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

function ago(now: number, minutes: number): string {
  return iso(now - minutes * MINUTE);
}

function future(now: number, days: number, hours = 0): string {
  const d = new Date(now + days * DAY + hours * 60 * MINUTE);
  d.setUTCMinutes(0, 0, 0);
  return d.toISOString();
}

function brief(user: MeDto): UserBriefDto {
  return {
    id: user.id,
    username: user.username,
    display_name: user.display_name,
    avatar_url: user.avatar_url,
    role: user.role,
    is_official: user.role === 'official',
  };
}

export function toUserBrief(record: MockUserRecord): UserBriefDto {
  return brief(record.user);
}

function makeUser(
  id: string,
  username: string,
  displayName: string,
  role: Role,
  faculty: string | null,
  course: number | null,
  createdAt: string,
): MeDto {
  return {
    id,
    username,
    display_name: displayName,
    avatar_url: null,
    role,
    is_official: role === 'official',
    faculty,
    course,
    privacy_settings: {
      show_faculty: false,
      show_course: false,
      show_activity: false,
    },
    created_at: createdAt,
  };
}

/** Простая прямоугольная геометрия корпуса вокруг центра. */
function outlineRect(lat: number, lon: number, dLat: number, dLon: number): BuildingDto['outline'] {
  return {
    type: 'Polygon',
    coordinates: [
      [
        [lon - dLon, lat - dLat],
        [lon + dLon, lat - dLat],
        [lon + dLon, lat + dLat],
        [lon - dLon, lat + dLat],
        [lon - dLon, lat - dLat],
      ],
    ],
  };
}

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '&':
        return '&amp;';
      case "'":
        return '&apos;';
      default:
        return '&quot;';
    }
  });
}

/** Генерирует схематичный SVG-план этажа (mock-аналог plan_url из S3). */
function floorPlanUrl(title: string, level: number, roomLabels: string[]): string {
  const boxes = roomLabels
    .slice(0, 4)
    .map((label, index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const x = 18 + col * 150;
      const y = 54 + row * 66;
      return (
        `<rect x="${x}" y="${y}" width="134" height="54" rx="8" fill="#eef2f7" stroke="#9fb0c4" stroke-width="1.5"/>` +
        `<text x="${x + 67}" y="${y + 32}" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" font-size="13" font-weight="600" fill="#39434f">${escapeXml(label)}</text>`
      );
    })
    .join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200">` +
    `<rect width="320" height="200" fill="#f7f9fb"/>` +
    `<rect x="6" y="6" width="308" height="188" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>` +
    `<text x="18" y="35" font-family="Segoe UI,Arial,sans-serif" font-size="15" font-weight="700" fill="#161b22">${escapeXml(title)}</text>` +
    `<text x="302" y="35" text-anchor="end" font-family="Segoe UI,Arial,sans-serif" font-size="12" fill="#7b8694">этаж ${level}</text>` +
    `<line x1="18" y1="44" x2="302" y2="44" stroke="#e2e8f0" stroke-width="1.5"/>` +
    boxes +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

interface FloorDef {
  level: number;
  plan: boolean;
  rooms: Array<{ number: string; name: string; location: PointDto }>;
}

interface BuildingDef {
  id: string;
  name: string;
  address: string;
  center: PointDto;
  dLat: number;
  dLon: number;
  floors: FloorDef[];
}

function createSeedData(): MockSeed {
  const now = Date.now();
  const createdLongAgo = ago(now, 30 * 24 * 60);

  const users: Record<string, MockUserRecord> = {};
  const addUser = (user: MeDto) => {
    users[user.id] = {
      user,
      password: 'demo1234',
      blocked: false,
      failedAttempts: 0,
      lockedUntil: null,
    };
  };
  addUser(makeUser(MOCK_IDS.users.me, 'ivan_p', 'Иван Петров', 'student', 'ФКН', 2, createdLongAgo));
  addUser(makeUser(MOCK_IDS.users.anna, 'anna_k', 'Анна К.', 'student', 'ФКН', 3, createdLongAgo));
  addUser(makeUser(MOCK_IDS.users.petya, 'petya_m', 'Пётр М.', 'student', 'ИЭ', 1, createdLongAgo));
  addUser(makeUser(MOCK_IDS.users.moderator, 'maria_mod', 'Мария С.', 'moderator', null, null, createdLongAgo));
  addUser(makeUser(MOCK_IDS.users.dean, 'dean_fkn', 'Деканат ФКН', 'official', 'ФКН', null, createdLongAgo));
  const usernames = new Map<string, string>();
  for (const record of Object.values(users)) {
    usernames.set(record.user.username, record.user.id);
  }

  const buildingDefs: BuildingDef[] = [
    {
      id: MOCK_IDS.buildings.a,
      name: 'Корпус А',
      address: 'ул. Университетская, 1',
      center: { lat: 55.9325, lon: 37.786 },
      dLat: 0.00075,
      dLon: 0.0011,
      floors: [
        {
          level: 1,
          plan: true,
          rooms: [
            { number: '101', name: 'Вестибюль', location: { lat: 55.9323, lon: 37.7862 } },
            { number: '102', name: 'Деканат', location: { lat: 55.9327, lon: 37.7858 } },
          ],
        },
        {
          level: 2,
          plan: true,
          rooms: [
            { number: '201', name: 'Аудитория 201', location: { lat: 55.9324, lon: 37.7859 } },
            { number: '202', name: 'Аудитория 202', location: { lat: 55.9327, lon: 37.7862 } },
          ],
        },
        {
          level: 3,
          plan: true,
          rooms: [
            { number: '301', name: 'Аудитория 301', location: { lat: 55.9325, lon: 37.7858 } },
            { number: '302', name: 'Лаборатория физики', location: { lat: 55.9326, lon: 37.7863 } },
          ],
        },
        {
          level: 4,
          plan: true,
          rooms: [{ number: '401', name: 'Актовый зал', location: { lat: 55.9325, lon: 37.786 } }],
        },
      ],
    },
    {
      id: MOCK_IDS.buildings.b,
      name: 'Корпус Б',
      address: 'ФКН, ул. Университетская, 3',
      center: { lat: 55.933, lon: 37.7915 },
      dLat: 0.0008,
      dLon: 0.0012,
      floors: [
        {
          level: 1,
          plan: true,
          rooms: [
            { number: '105', name: 'Аудитория 105', location: { lat: 55.9329, lon: 37.7913 } },
            { number: '110', name: 'Коворкинг «Точка»', location: { lat: 55.9331, lon: 37.7918 } },
          ],
        },
        {
          level: 2,
          plan: true,
          rooms: [
            { number: '205', name: 'Аудитория 205', location: { lat: 55.933, lon: 37.7912 } },
            { number: '210', name: 'Компьютерный класс', location: { lat: 55.9331, lon: 37.7919 } },
          ],
        },
        {
          level: 3,
          plan: true,
          rooms: [
            { number: '305', name: 'Аудитория 305', location: { lat: 55.933, lon: 37.7915 } },
            { number: '312', name: 'Аудитория 312', location: { lat: 55.9329, lon: 37.7918 } },
          ],
        },
        {
          level: 4,
          plan: true,
          rooms: [{ number: '405', name: 'Конференц-зал', location: { lat: 55.9328, lon: 37.7916 } }],
        },
      ],
    },
    {
      id: MOCK_IDS.buildings.library,
      name: 'Библиотека',
      address: 'ул. Университетская, 2',
      center: { lat: 55.9305, lon: 37.7865 },
      dLat: 0.0006,
      dLon: 0.0009,
      floors: [
        {
          level: 1,
          plan: true,
          rooms: [
            { number: 'Абонемент', name: 'Читальный зал', location: { lat: 55.9305, lon: 37.7864 } },
            { number: 'Вход', name: 'Главный вход', location: { lat: 55.9306, lon: 37.7867 } },
          ],
        },
        {
          level: 2,
          plan: true,
          rooms: [{ number: 'Коворкинг', name: 'Тихая зона', location: { lat: 55.9305, lon: 37.7866 } }],
        },
        {
          level: 3,
          plan: true,
          rooms: [{ number: 'Архив', name: 'Архив библиотеки', location: { lat: 55.9304, lon: 37.7865 } }],
        },
      ],
    },
    {
      id: MOCK_IDS.buildings.canteen,
      name: 'Столовая',
      address: 'ул. Университетская, 4',
      center: { lat: 55.93, lon: 37.7925 },
      dLat: 0.0005,
      dLon: 0.0008,
      floors: [
        {
          level: 1,
          plan: true,
          rooms: [
            { number: 'Зал', name: 'Обеденный зал', location: { lat: 55.93, lon: 37.7925 } },
            { number: 'Раздача', name: 'Линия раздачи', location: { lat: 55.9301, lon: 37.7927 } },
          ],
        },
      ],
    },
    {
      id: MOCK_IDS.buildings.dorm,
      name: 'Общежитие №1',
      address: 'ул. Студенческая, 1',
      center: { lat: 55.928, lon: 37.7865 },
      dLat: 0.0009,
      dLon: 0.0012,
      floors: [
        {
          level: 1,
          plan: true,
          rooms: [
            { number: '101', name: 'Комната 101', location: { lat: 55.928, lon: 37.7864 } },
            { number: 'Кухня', name: 'Общая кухня', location: { lat: 55.9281, lon: 37.7867 } },
          ],
        },
        {
          level: 2,
          plan: true,
          rooms: [{ number: '204', name: 'Комната 204', location: { lat: 55.928, lon: 37.7866 } }],
        },
        {
          level: 3,
          plan: true,
          rooms: [{ number: '305', name: 'Комната 305', location: { lat: 55.9279, lon: 37.7865 } }],
        },
        {
          level: 4,
          plan: true,
          rooms: [{ number: '402', name: 'Комната 402', location: { lat: 55.928, lon: 37.7865 } }],
        },
        {
          level: 5,
          plan: false,
          rooms: [{ number: '501', name: 'Комната 501', location: { lat: 55.9281, lon: 37.7865 } }],
        },
      ],
    },
    {
      id: MOCK_IDS.buildings.stadium,
      name: 'Стадион',
      address: 'Спортивный городок',
      center: { lat: 55.9272, lon: 37.795 },
      dLat: 0.0007,
      dLon: 0.0013,
      floors: [],
    },
  ];

  const buildings: BuildingDto[] = [];
  const buildingLocations = new Map<string, PointDto>();
  const floors: FloorDto[] = [];
  const rooms: RoomDto[] = [];
  const searchIndex: SearchResultDto[] = [];
  let floorCounter = 0;
  let roomCounter = 0;

  for (const def of buildingDefs) {
    buildings.push({
      id: def.id,
      name: def.name,
      address: def.address,
      outline: outlineRect(def.center.lat, def.center.lon, def.dLat, def.dLon),
      floors_count: def.floors.length,
    });
    buildingLocations.set(def.id, def.center);
    searchIndex.push({
      kind: 'building',
      id: def.id,
      title: def.name,
      subtitle: def.address,
      location: def.center,
      building_id: def.id,
    });

    for (const floorDef of def.floors) {
      floorCounter += 1;
      const floorId = `f0000000-0000-4000-8000-${String(floorCounter).padStart(12, '0')}`;
      const roomLabels = floorDef.rooms.map((r) => (r.number.match(/^\d+$/) ? r.number : r.name));
      floors.push({
        id: floorId,
        building_id: def.id,
        level: floorDef.level,
        plan_url: floorDef.plan
          ? floorPlanUrl(def.name, floorDef.level, roomLabels)
          : null,
      });
      for (const roomDef of floorDef.rooms) {
        roomCounter += 1;
        const roomId = `d0000000-0000-4000-8000-${String(roomCounter).padStart(12, '0')}`;
        const room: RoomDto = {
          id: roomId,
          floor_id: floorId,
          number: roomDef.number,
          name: roomDef.name,
          location: roomDef.location,
        };
        rooms.push(room);
        searchIndex.push({
          kind: 'room',
          id: roomId,
          title: `Аудитория ${roomDef.number}`,
          subtitle: `${def.name}, ${floorDef.level} этаж · ${roomDef.name}`,
          location: roomDef.location,
          building_id: def.id,
        });
      }
    }
  }

  const pois: PoiDto[] = [
    {
      id: 'e0000000-0000-4000-8000-000000000001',
      building_id: MOCK_IDS.buildings.library,
      floor_id: null,
      name: 'Библиотека',
      category: 'library',
      location: { lat: 55.9305, lon: 37.7865 },
    },
    {
      id: 'e0000000-0000-4000-8000-000000000002',
      building_id: MOCK_IDS.buildings.canteen,
      floor_id: null,
      name: 'Столовая',
      category: 'canteen',
      location: { lat: 55.93, lon: 37.7925 },
    },
    {
      id: 'e0000000-0000-4000-8000-000000000003',
      building_id: MOCK_IDS.buildings.stadium,
      floor_id: null,
      name: 'Стадион',
      category: 'sport',
      location: { lat: 55.9272, lon: 37.795 },
    },
    {
      id: 'e0000000-0000-4000-8000-000000000004',
      building_id: MOCK_IDS.buildings.b,
      floor_id: null,
      name: 'Кофе-поинт',
      category: 'cafe',
      location: { lat: 55.9329, lon: 37.7922 },
    },
  ];
  for (const poi of pois) {
    searchIndex.push({
      kind: 'poi',
      id: poi.id,
      title: poi.name,
      subtitle: `Точка интереса · ${poi.category}`,
      location: poi.location,
      building_id: poi.building_id,
    });
  }

  const marker = (
    base: Omit<
      MockMarkerRecord,
      'likedBy' | 'baseLikes' | 'updated_at' | 'resolved_at' | 'photos'
    > & {
      likes?: number;
      likedBy?: string[];
      created_at: string;
      resolved_at?: string | null;
      photos?: MarkerPhotoDto[];
    },
  ): MockMarkerRecord => ({
    ...base,
    photos: base.photos ?? [],
    updated_at: base.created_at,
    resolved_at: base.resolved_at ?? null,
    baseLikes: base.likes ?? 0,
    likedBy: new Set(base.likedBy ?? []),
  });

  const markers: MockMarkerRecord[] = [
    marker({
      id: MOCK_IDS.markers.concert,
      type: 'event',
      text: 'Campus Concert: живая музыка во дворе главного корпуса',
      location: { lat: 55.9318, lon: 37.7875 },
      status: 'published',
      authorId: MOCK_IDS.users.anna,
      event_starts_at: future(now, 3, 3),
      question_deadline: null,
      incident_is_dangerous: null,
      expires_at: iso(now + 7 * DAY),
      created_at: ago(now, 2),
      likes: 12,
      photos: [
        {
          id: 'a0000000-0000-4000-8000-000000000001',
          url: 'mock://photo/concert-1',
          sort_order: 0,
        },
      ],
    }),
    marker({
      id: MOCK_IDS.markers.schedule,
      type: 'question',
      text: 'Где найти расписание консультаций к сессии?',
      location: { lat: 55.9328, lon: 37.791 },
      status: 'published',
      authorId: MOCK_IDS.users.petya,
      event_starts_at: null,
      question_deadline: future(now, 1, 5),
      incident_is_dangerous: null,
      expires_at: iso(now + 7 * DAY),
      created_at: ago(now, 4),
      likes: 4,
    }),
    marker({
      id: MOCK_IDS.markers.glass,
      type: 'incident',
      text: 'Разбито стекло у входа в библиотеку',
      location: { lat: 55.9306, lon: 37.7871 },
      status: 'published',
      authorId: MOCK_IDS.users.petya,
      event_starts_at: null,
      question_deadline: null,
      incident_is_dangerous: true,
      expires_at: iso(now + 7 * DAY),
      created_at: ago(now, 6),
      likes: 7,
      photos: [
        {
          id: 'a0000000-0000-4000-8000-000000000003',
          url: 'mock://photo/glass-1',
          sort_order: 0,
        },
      ],
    }),
    marker({
      id: MOCK_IDS.markers.libraryHours,
      type: 'announcement',
      text: 'Библиотека работает до 23:00 на время сессии',
      location: { lat: 55.9308, lon: 37.7862 },
      status: 'published',
      authorId: MOCK_IDS.users.dean,
      event_starts_at: null,
      question_deadline: null,
      incident_is_dangerous: null,
      expires_at: iso(now + 7 * DAY),
      created_at: ago(now, 12),
      likes: 9,
    }),
    marker({
      id: MOCK_IDS.markers.studyGroup,
      type: 'question',
      text: 'Кто идёт на Study Group Q в четверг?',
      location: { lat: 55.9332, lon: 37.7922 },
      status: 'published',
      authorId: MOCK_IDS.users.anna,
      event_starts_at: null,
      question_deadline: future(now, 4, 2),
      incident_is_dangerous: null,
      expires_at: iso(now + 7 * DAY),
      created_at: ago(now, 18),
      likes: 3,
    }),
    marker({
      id: MOCK_IDS.markers.textbooks,
      type: 'announcement',
      text: 'Отдам учебники по матанализу бесплатно',
      location: { lat: 55.9282, lon: 37.7868 },
      status: 'published',
      authorId: MOCK_IDS.users.me,
      event_starts_at: null,
      question_deadline: null,
      incident_is_dangerous: null,
      expires_at: iso(now + 7 * DAY),
      created_at: ago(now, 26),
      likes: 15,
      likedBy: [MOCK_IDS.users.me],
      photos: [
        {
          id: 'a0000000-0000-4000-8000-000000000006',
          url: 'mock://photo/books-1',
          sort_order: 0,
        },
        {
          id: 'a0000000-0000-4000-8000-000000000007',
          url: 'mock://photo/books-2',
          sort_order: 1,
        },
      ],
    }),
    marker({
      id: MOCK_IDS.markers.bikeBarrier,
      type: 'incident',
      text: 'Сломан велосипедный парковочный барьер',
      location: { lat: 55.9277, lon: 37.7945 },
      status: 'published',
      authorId: MOCK_IDS.users.petya,
      event_starts_at: null,
      question_deadline: null,
      incident_is_dangerous: false,
      expires_at: iso(now + 7 * DAY),
      created_at: ago(now, 34),
      likes: 2,
    }),
    marker({
      id: MOCK_IDS.markers.movieNight,
      type: 'event',
      text: 'Movie night в общежитии №1: смотрим «Интерстеллар»',
      location: { lat: 55.9279, lon: 37.7872 },
      status: 'published',
      authorId: MOCK_IDS.users.anna,
      event_starts_at: future(now, 2, 5),
      question_deadline: null,
      incident_is_dangerous: null,
      expires_at: iso(now + 7 * DAY),
      created_at: ago(now, 48),
      likes: 21,
    }),
    marker({
      id: MOCK_IDS.markers.archived,
      type: 'announcement',
      text: 'Собрание первокурсников в актовом зале',
      location: { lat: 55.9325, lon: 37.786 },
      status: 'published',
      authorId: MOCK_IDS.users.dean,
      event_starts_at: null,
      question_deadline: null,
      incident_is_dangerous: null,
      expires_at: ago(now, 7 * 24 * 60),
      created_at: ago(now, 12 * 24 * 60),
      likes: 5,
    }),
  ];

  const comment = (
    id: string,
    markerId: string,
    authorId: string,
    text: string,
    minutesAgo: number,
    parentId: string | null = null,
  ): CommentDto => {
    const authorRecord = users[authorId];
    const commentId = `k0000000-0000-4000-8000-${id.padStart(12, '0')}`;
    return {
      id: commentId,
      marker_id: markerId,
      parent_id: parentId
        ? `k0000000-0000-4000-8000-${parentId.padStart(12, '0')}`
        : null,
      author: authorRecord ? toUserBrief(authorRecord) : {
        id: authorId,
        username: 'unknown',
        display_name: 'Пользователь',
        avatar_url: null,
        role: 'student',
        is_official: false,
      },
      text,
      status: 'published',
      mentions: [],
      replies_count: 0,
      created_at: ago(now, minutesAgo),
    };
  };

  const comments: CommentDto[] = [
    comment('1', MOCK_IDS.markers.concert, MOCK_IDS.users.petya, 'Отлично, приду!', 1),
    comment('2', MOCK_IDS.markers.concert, MOCK_IDS.users.me, 'А во сколько начало?', 1),
    comment('3', MOCK_IDS.markers.concert, MOCK_IDS.users.anna, 'В 19:00, вход свободный', 0, '2'),
    comment('4', MOCK_IDS.markers.schedule, MOCK_IDS.users.anna, 'На сайте факультета, вкладка «Сессия».', 12),
    comment('5', MOCK_IDS.markers.glass, MOCK_IDS.users.me, 'Уже сообщил в службу кампуса.', 4),
    comment('6', MOCK_IDS.markers.studyGroup, MOCK_IDS.users.me, 'Я приду, возьму ноутбук.', 9),
    comment('7', MOCK_IDS.markers.studyGroup, MOCK_IDS.users.petya, 'Тоже буду.', 7, '6'),
  ];

  // Пересчитываем replies_count после создания дерева.
  for (const c of comments) {
    if (c.parent_id) {
      const parent = comments.find((p) => p.id === c.parent_id);
      if (parent) parent.replies_count += 1;
    }
  }

  const notifications: NotificationDto[] = [
    {
      id: '90000000-0000-4000-8000-000000000001',
      type: 'reply',
      actor: toUserBrief(users[MOCK_IDS.users.anna]!),
      marker_id: MOCK_IDS.markers.concert,
      comment_id: 'k0000000-0000-4000-8000-000000000003',
      is_read: false,
      created_at: ago(now, 2),
    },
    {
      id: '90000000-0000-4000-8000-000000000002',
      type: 'mention',
      actor: toUserBrief(users[MOCK_IDS.users.petya]!),
      marker_id: MOCK_IDS.markers.studyGroup,
      comment_id: 'k0000000-0000-4000-8000-000000000007',
      is_read: false,
      created_at: ago(now, 3),
    },
    {
      id: '90000000-0000-4000-8000-000000000003',
      type: 'moderation',
      actor: toUserBrief(users[MOCK_IDS.users.moderator]!),
      marker_id: MOCK_IDS.markers.glass,
      comment_id: null,
      is_read: false,
      created_at: ago(now, 8),
    },
    {
      id: '90000000-0000-4000-8000-000000000004',
      type: 'reply',
      actor: toUserBrief(users[MOCK_IDS.users.anna]!),
      marker_id: MOCK_IDS.markers.libraryHours,
      comment_id: null,
      is_read: true,
      created_at: ago(now, 12),
    },
    {
      id: '90000000-0000-4000-8000-000000000005',
      type: 'moderation',
      actor: toUserBrief(users[MOCK_IDS.users.moderator]!),
      marker_id: MOCK_IDS.markers.textbooks,
      comment_id: null,
      is_read: true,
      created_at: ago(now, 15),
    },
  ];

  const report = (
    id: string,
    reporterId: string,
    targetType: ReportTargetType,
    targetId: string,
    preview: string,
    reason: ReportReason,
    minutesAgo: number,
  ): ReportDto => ({
    id: `r0000000-0000-4000-8000-${id.padStart(12, '0')}`,
    reporter: toUserBrief(users[reporterId]!),
    target: { type: targetType, id: targetId, preview },
    reason,
    status: 'pending',
    created_at: ago(now, minutesAgo),
  });

  const reports: ReportDto[] = [
    report(
      '1',
      MOCK_IDS.users.petya,
      'marker',
      MOCK_IDS.markers.glass,
      'Разбито стекло у входа в библиотеку',
      'misinformation',
      5,
    ),
    report(
      '2',
      MOCK_IDS.users.anna,
      'marker',
      MOCK_IDS.markers.bikeBarrier,
      'Сломан велосипедный парковочный барьер',
      'spam',
      18,
    ),
  ];

  const moderationActions: ModerationActionDto[] = [
    {
      id: 'm0000000-0000-4000-8000-000000000001',
      moderator: toUserBrief(users[MOCK_IDS.users.moderator]!),
      report_id: null,
      target_type: 'comment',
      target_id: 'k0000000-0000-4000-8000-000000000099',
      action: 'hide',
      reason: 'Оскорбление в комментарии',
      created_at: ago(now, 35),
    },
  ];

  return {
    users,
    usernames,
    markers,
    comments,
    notifications,
    reports,
    moderationActions,
    buildings,
    buildingLocations,
    floors,
    rooms,
    pois,
    searchIndex,
  };
}

export function createSeed(): MockSeed {
  return createSeedData();
}

export { brief as buildUserBrief };
