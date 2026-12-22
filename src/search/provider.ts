import type { SerpResult } from '../domain/types';

export interface SearchParams {
  query: string;
  /** País de Google: "mx", "ar". */
  gl: string;
  /** Idioma de Google: "es", "en". */
  hl: string;
  /** Hasta 10 por query: más de 10 le cuesta 2 créditos a Serper. */
  num?: number;
}

export interface SearchProvider {
  readonly name: string;
  search(params: SearchParams): Promise<SerpResult[]>;
}
