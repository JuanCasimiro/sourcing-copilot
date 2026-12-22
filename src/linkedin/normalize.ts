// Acepta linkedin.com, www.linkedin.com y subdominios de país/idioma (mx., ar., es., m.).
const HOST_RE = /^([a-z]{1,3}\.)?linkedin\.com$/i;

export interface NormalizedProfile {
  slug: string;
  url: string;
}

/**
 * Lleva cualquier URL de perfil a `https://www.linkedin.com/in/{slug}/`.
 * Devuelve null si no es un perfil personal (/company, /posts, /pub/dir, otro dominio).
 */
export function normalizeLinkedinUrl(input: string): NormalizedProfile | null {
  let raw = input.trim();
  if (!raw) return null;
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (!HOST_RE.test(url.hostname)) return null;

  const parts = url.pathname.split('/').filter(Boolean);
  if (parts[0]?.toLowerCase() !== 'in' || !parts[1]) return null;

  let slug = parts[1];
  try {
    slug = decodeURIComponent(slug);
  } catch {
    // slug mal codificado: se usa tal cual
  }
  slug = slug.normalize('NFC').toLowerCase().trim();
  if (!slug) return null;

  return { slug, url: `https://www.linkedin.com/in/${encodeURIComponent(slug)}/` };
}

/**
 * Título de Google de un perfil: "Nombre Apellido - Titular - Empresa | LinkedIn".
 */
export function parseSerpTitle(title: string): { fullName: string; headline: string } {
  const clean = title.replace(/\s*[|\-–—]\s*LinkedIn\s*$/i, '').trim();
  const parts = clean.split(/\s+[-–—]\s+/);
  return {
    fullName: (parts[0] ?? '').trim(),
    headline: parts.slice(1).join(' - ').trim(),
  };
}
