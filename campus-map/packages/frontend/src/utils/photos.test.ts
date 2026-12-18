import { describe, expect, it } from 'vitest';
import { resolvePhotoUrl } from './photos';

describe('resolvePhotoUrl', () => {
  it('возвращает реальные ссылки без изменений', () => {
    expect(resolvePhotoUrl('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
    expect(resolvePhotoUrl('blob:http://localhost/abc')).toBe('blob:http://localhost/abc');
  });

  it('достраивает относительные ссылки до origin API', () => {
    expect(resolvePhotoUrl('/api/v1/uploads/files/abc')).toBe(
      'http://localhost:3000/api/v1/uploads/files/abc',
    );
  });

  it('превращает mock://photo в data-URL SVG', () => {
    const result = resolvePhotoUrl('mock://photo/concert-1');
    expect(result.startsWith('data:image/svg+xml')).toBe(true);
    expect(decodeURIComponent(result)).toContain('concert-1');
  });
});
