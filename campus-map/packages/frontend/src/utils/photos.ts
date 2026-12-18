import { API_BASE_URL } from '@campus-map/shared';

/**
 * Mock-фото хранятся как `mock://photo/<key>` — для отображения
 * превращаем их в детерминированную SVG-заглушку (data URL).
 * Относительные пути `/api/...` достраиваем до origin API, иначе браузер
 * запросит их с origin фронтенда (например, Vite на :5173).
 * Реальные ссылки (http/https, blob:) возвращаются как есть.
 */
export function resolvePhotoUrl(url: string): string {
  if (url.startsWith('/')) {
    const base = import.meta.env.VITE_API_BASE_URL ?? API_BASE_URL;
    try {
      return new URL(url, base).toString();
    } catch {
      return url;
    }
  }
  if (!url.startsWith('mock://')) return url;
  const key = url.replace(/^mock:\/\/photo\//, '').slice(0, 24);
  const hue = Array.from(key).reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 360;
  const label = key.replace(/[&<>"']/g, '');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="hsl(${hue},45%,72%)"/>` +
    `<stop offset="1" stop-color="hsl(${(hue + 40) % 360},45%,52%)"/>` +
    `</linearGradient></defs>` +
    `<rect width="320" height="200" fill="url(#g)"/>` +
    `<circle cx="252" cy="46" r="20" fill="rgba(255,255,255,.55)"/>` +
    `<path d="M0 168 L92 96 L142 134 L204 78 L320 168 L320 200 L0 200 Z" fill="rgba(255,255,255,.45)"/>` +
    `<text x="16" y="186" font-family="Segoe UI,Arial,sans-serif" font-size="13" font-weight="600" fill="#ffffff">${label}</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
