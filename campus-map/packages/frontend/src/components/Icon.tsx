import type { CSSProperties } from 'react';

export const ICON_PATHS = {
  star: '<path d="M12 3.2l2.7 5.5 6 .9-4.35 4.25 1.03 6L12 16.95 6.62 19.85l1.03-6L3.3 9.6l6-.9z"/>',
  help: '<circle cx="12" cy="12" r="9.2"/><path d="M9.3 9.2a2.8 2.8 0 0 1 5.45.9c0 1.9-2.7 2.2-2.7 4"/><circle cx="12" cy="17.2" r=".9" fill="currentColor" stroke="none"/>',
  alert: '<path d="M12 3.6L21 19.2H3z"/><path d="M12 9v4.4"/><circle cx="12" cy="16.6" r=".9" fill="currentColor" stroke="none"/>',
  info: '<circle cx="12" cy="12" r="9.2"/><path d="M12 10.8v5.6"/><circle cx="12" cy="7.6" r=".9" fill="currentColor" stroke="none"/>',
  search: '<circle cx="11" cy="11" r="6.4"/><path d="M16 16l4.2 4.2"/>',
  sliders: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2.2"/><circle cx="9" cy="16" r="2.2"/>',
  bell: '<path d="M6.5 9.5a5.5 5.5 0 0 1 11 0c0 4 1.5 5.5 1.5 5.5H5s1.5-1.5 1.5-5.5z"/><path d="M10 18.5a2.2 2.2 0 0 0 4 0"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.8 20a7.4 7.4 0 0 1 14.4 0"/>',
  map: '<path d="M9 3.5L3.6 5.8v14.7L9 18.2l6 2.3 5.4-2.3V3.5L15 5.8z"/><path d="M9 3.5v14.7M15 5.8v14.7"/>',
  'chev-left': '<path d="M15 5l-7 7 7 7"/>',
  'chev-right': '<path d="M9 5l7 7-7 7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  share: '<circle cx="17.5" cy="6" r="2.6"/><circle cx="6.5" cy="12" r="2.6"/><circle cx="17.5" cy="18" r="2.6"/><path d="M8.8 10.8l6.4-3.5M8.8 13.2l6.4 3.5"/>',
  flag: '<path d="M5.5 21V4"/><path d="M5.5 4.5h9.3l-1.4 3.6 1.4 3.6H5.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 6.5"/>',
  send: '<path d="M21 3L10.5 13.5M21 3l-6.6 18-3.9-7.5L3 9.6z"/>',
  camera: '<path d="M4 8.5h3l1.6-2.4h6.8L17 8.5h3v11H4z"/><circle cx="12" cy="13.8" r="3.2"/>',
  locate: '<circle cx="12" cy="12" r="3.4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
  shield: '<path d="M12 3l7 2.6v6c0 4.5-3 7.3-7 9.4-4-2.1-7-4.9-7-9.4v-6z"/><path d="M9 12l2.1 2.1L15.2 10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3.2 2"/>',
  logout: '<path d="M14 7V5H5v14h9v-2"/><path d="M10 12h11M18 8.5l3.5 3.5-3.5 3.5"/>',
  pin: '<path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  comment: '<path d="M21 12a8 8 0 0 1-8 8H4l2.2-3.9A8 8 0 1 1 21 12z"/>',
  thumb: '<path d="M7 21V10l4.5-7c1.6.2 2.4 1.4 2.1 3L13 10h5.2a2.3 2.3 0 0 1 2.2 2.9l-1.7 6.2A2.6 2.6 0 0 1 16.2 21z"/><path d="M7 10H3.8v11H7"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.7 2.6 2.7 15.4 0 18M12 3c-2.6 2.6-2.6 15.4 0 18"/>',
  building: '<path d="M4 21V5l8-2v18M12 21V8l8 2v11"/><path d="M7 8h2M7 12h2M7 16h2M15 12h2M15 16h2"/>',
  eye: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  'eye-off': '<path d="M3 3l18 18"/><path d="M10.6 6.1c.5-.1.9-.1 1.4-.1 6 0 9.5 6.2 9.5 6.2a17 17 0 0 1-3 3.7M6.3 6.9A16.6 16.6 0 0 0 2.5 12S6 18.2 12 18.2c1.6 0 3-.4 4.3-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  photo: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4.5 17l4.6-4.4 3.2 3.1 2.5-2.4 4.7 4.2"/>',
  edit: '<path d="M4 20h4.2L20 8.2 15.8 4 4 15.8z"/><path d="M13.4 6.4L17.6 10.6"/>',
} as const;

export type IconName = keyof typeof ICON_PATHS;

interface IconProps {
  name: IconName;
  size?: number;
  stroke?: number;
  className?: string;
  style?: CSSProperties;
}

/** SVG-иконка из статического набора (декоративная, скрыта от скринридеров). */
export function Icon({ name, size = 18, stroke = 1.8, className, style }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
      style={style}
      dangerouslySetInnerHTML={{ __html: ICON_PATHS[name] }}
    />
  );
}

/** Тот же SVG строкой — для HTML-иконок Leaflet divIcon. */
export function iconHtml(name: IconName, size = 18, stroke = 1.8): string {
  return (
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" ` +
    `stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
    `${ICON_PATHS[name]}</svg>`
  );
}
