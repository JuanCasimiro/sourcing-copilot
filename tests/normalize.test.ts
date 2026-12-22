import { describe, expect, it } from 'vitest';
import { normalizeLinkedinUrl, parseSerpTitle } from '../src/linkedin/normalize';

describe('normalizeLinkedinUrl', () => {
  const canonical = 'https://www.linkedin.com/in/mariana-olvera-ruiz-4a1b22/';

  it.each([
    'https://mx.linkedin.com/in/mariana-olvera-ruiz-4a1b22',
    'https://www.linkedin.com/in/Mariana-Olvera-Ruiz-4a1b22/?originalSubdomain=mx',
    'http://linkedin.com/in/mariana-olvera-ruiz-4a1b22/es',
    'linkedin.com/in/mariana-olvera-ruiz-4a1b22#experience',
    'https://m.linkedin.com/in/mariana-olvera-ruiz-4a1b22/',
  ])('lleva %s a la forma canónica', (input) => {
    expect(normalizeLinkedinUrl(input)).toEqual({ slug: 'mariana-olvera-ruiz-4a1b22', url: canonical });
  });

  it('unifica slugs con tilde, codificados o no', () => {
    const a = normalizeLinkedinUrl('https://mx.linkedin.com/in/h%C3%A9ctor-zavala-cruz');
    const b = normalizeLinkedinUrl('https://www.linkedin.com/in/Héctor-Zavala-Cruz/');
    expect(a?.slug).toBe('héctor-zavala-cruz');
    expect(a).toEqual(b);
    expect(a?.url).toBe('https://www.linkedin.com/in/h%C3%A9ctor-zavala-cruz/');
  });

  it.each([
    'https://www.linkedin.com/company/perfotec-del-golfo',
    'https://www.linkedin.com/posts/alguien_actividad-123',
    'https://www.linkedin.com/pub/dir/Juan/Perez',
    'https://www.linkedin.com/in/',
    'https://linkedin.com.evil.example/in/alguien',
    'https://example.com/in/alguien',
    'no es una url',
    '',
  ])('rechaza %s', (input) => {
    expect(normalizeLinkedinUrl(input)).toBeNull();
  });
});

describe('parseSerpTitle', () => {
  it('separa nombre y titular', () => {
    expect(parseSerpTitle('Ernesto Camacho Lira - Drilling Supervisor - Servicios Petroleros Usumacinta | LinkedIn')).toEqual({
      fullName: 'Ernesto Camacho Lira',
      headline: 'Drilling Supervisor - Servicios Petroleros Usumacinta',
    });
  });

  it('no parte apellidos con guion', () => {
    expect(parseSerpTitle('Ana Pérez-Gil – UX Designer | LinkedIn')).toEqual({
      fullName: 'Ana Pérez-Gil',
      headline: 'UX Designer',
    });
  });

  it('tolera un título sin titular', () => {
    expect(parseSerpTitle('Sofía Barrientos | LinkedIn')).toEqual({ fullName: 'Sofía Barrientos', headline: '' });
  });
});
