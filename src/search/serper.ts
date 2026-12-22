import type { SerpResult } from '../domain/types';
import type { SearchParams, SearchProvider } from './provider';

const SERPER_URL = 'https://google.serper.dev/search';
const RESOLVE_URL = 'https://google.serper.dev/resolve';
/** Espera máxima si Serper pide reintentar la resolución de links. */
const MAX_RETRY_WAIT_SECONDS = 45;

type SerperResponse = { organic?: Array<Record<string, unknown>>; retryAfter?: number };

/**
 * Desde 2026 Google envuelve los links de los resultados en una redirección opaca
 * (google.com/goto?url=...). Serper resuelve los primeros y deja el resto así.
 */
export function isGoogleRedirect(link: string): boolean {
  return /^https:\/\/(www\.)?google\.[a-z.]+\/goto\?/.test(link);
}

export class SerperClient implements SearchProvider {
  readonly name = 'serper';

  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {
    if (!apiKey) throw new Error('Falta SERPER_API_KEY');
  }

  async search({ query, gl, hl, num = 10 }: SearchParams): Promise<SerpResult[]> {
    let data = await this.post(SERPER_URL, { q: query, gl, hl, num }, 20_000);
    if (hasRedirects(data)) data = await this.resolveLinks(data);

    return (data.organic ?? [])
      .filter((r) => typeof r.link === 'string')
      .map((r) => ({
        title: String(r.title ?? ''),
        link: String(r.link),
        snippet: String(r.snippet ?? ''),
        position: typeof r.position === 'number' ? r.position : undefined,
      }));
  }

  /**
   * Pide los links reales al endpoint /resolve de Serper (nunca a Google directo).
   * Si no se pueden resolver, devuelve la respuesta original: los links quedan marcados
   * como redirección y quien llama decide qué hacer con ellos.
   */
  private async resolveLinks(original: SerperResponse): Promise<SerperResponse> {
    try {
      let resolved = await this.post(RESOLVE_URL, original, 60_000);
      if (resolved.retryAfter) {
        await this.sleep(Math.min(resolved.retryAfter, MAX_RETRY_WAIT_SECONDS) * 1000);
        resolved = await this.post(RESOLVE_URL, original, 60_000);
      }
      return Array.isArray(resolved.organic) ? resolved : original;
    } catch {
      return original;
    }
  }

  private async post(url: string, body: unknown, timeoutMs: number): Promise<SerperResponse> {
    const res = await this.fetchFn(url, {
      method: 'POST',
      headers: { 'X-API-KEY': this.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      throw new Error(`Serper respondió ${res.status}: ${(await res.text()).slice(0, 200)}`);
    }
    return (await res.json()) as SerperResponse;
  }
}

function hasRedirects(data: SerperResponse): boolean {
  return (data.organic ?? []).some((r) => typeof r.link === 'string' && isGoogleRedirect(r.link));
}
