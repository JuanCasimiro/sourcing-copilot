import type { SerpResult } from '../domain/types';
import type { SearchParams, SearchProvider } from './provider';
import fixtures from './fixtures/oil-gas-mx.json';

/**
 * Búsqueda sin red ni créditos. Cada query devuelve una parte distinta de los fixtures
 * (según un hash del texto), así queries diferentes traen perfiles repetidos y la
 * deduplicación se ejercita de verdad.
 */
export class MockSearchProvider implements SearchProvider {
  readonly name = 'mock';
  readonly calls: SearchParams[] = [];

  constructor(private readonly results: SerpResult[] = fixtures as SerpResult[]) {}

  async search(params: SearchParams): Promise<SerpResult[]> {
    this.calls.push(params);
    const offset = hash(params.query) % 3;
    return this.results.filter((_, i) => (i + offset) % 3 !== 0).slice(0, params.num ?? 10);
  }
}

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}
