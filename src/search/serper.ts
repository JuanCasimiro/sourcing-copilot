import type { SerpResult } from '../domain/types';
import type { SearchParams, SearchProvider } from './provider';

const SERPER_URL = 'https://google.serper.dev/search';

export class SerperClient implements SearchProvider {
  readonly name = 'serper';

  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    if (!apiKey) throw new Error('Falta SERPER_API_KEY');
  }

  async search({ query, gl, hl, num = 10 }: SearchParams): Promise<SerpResult[]> {
    const res = await this.fetchFn(SERPER_URL, {
      method: 'POST',
      headers: { 'X-API-KEY': this.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: query, gl, hl, num }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      throw new Error(`Serper respondió ${res.status}: ${(await res.text()).slice(0, 200)}`);
    }
    const data = (await res.json()) as { organic?: Array<Record<string, unknown>> };
    return (data.organic ?? [])
      .filter((r) => typeof r.link === 'string')
      .map((r) => ({
        title: String(r.title ?? ''),
        link: String(r.link),
        snippet: String(r.snippet ?? ''),
        position: typeof r.position === 'number' ? r.position : undefined,
      }));
  }
}
