import { MockCampusApi } from './mockApi';
import { createHttpCampusApi } from './httpApi';
import type { CampusApi } from './types';

/** По умолчанию используется mock-адаптер; VITE_USE_MOCK=false включает HTTP/WebSocket-клиент. */
function createApi(): CampusApi {
  const useMock = import.meta.env.VITE_USE_MOCK !== 'false';
  return useMock ? new MockCampusApi() : createHttpCampusApi();
}

export const api: CampusApi = createApi();

export type { CampusApi, DemoApi, RealtimeHandlers, RealtimeStatus } from './types';
export { createHttpCampusApi } from './httpApi';
export { MockCampusApi } from './mockApi';
export { ApiError, errorMessage, makeProblem } from './errors';
