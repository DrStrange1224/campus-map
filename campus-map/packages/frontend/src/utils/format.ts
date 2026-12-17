import type { Lang } from '../i18n';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** «5 мин назад» / «5 min ago» по RFC 3339 timestamp. */
export function timeAgo(iso: string, lang: Lang, now: number = Date.now()): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diff = Math.max(0, now - ts);
  if (diff < MINUTE) return lang === 'ru' ? 'только что' : 'just now';
  if (diff < HOUR) {
    const n = Math.floor(diff / MINUTE);
    return lang === 'ru' ? `${n} мин назад` : `${n} min ago`;
  }
  if (diff < DAY) {
    const n = Math.floor(diff / HOUR);
    return lang === 'ru' ? `${n} ч назад` : `${n} h ago`;
  }
  const n = Math.floor(diff / DAY);
  return lang === 'ru' ? `${n} дн назад` : `${n} d ago`;
}

/** Дата и время в локали интерфейса: «20 нояб., 19:00» / «Nov 20, 07:00 PM». */
export function formatDateTime(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-US', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

/** Инициалы для аватара (до 2 символов). */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('');
}

/** Значение datetime-local → ISO (или undefined, если пусто/некорректно). */
export function localInputToIso(value: string): string | undefined {
  if (!value) return undefined;
  const ms = new Date(value).getTime();
  if (!Number.isFinite(ms)) return undefined;
  return new Date(ms).toISOString();
}

/** ISO → значение для input[type=datetime-local] в локальном времени. */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
