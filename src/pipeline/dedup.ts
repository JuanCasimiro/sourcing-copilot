import type { Candidate, SerpResult } from '../domain/types';
import { normalizeLinkedinUrl, parseSerpTitle } from '../linkedin/normalize';

export interface QueryResults {
  query: string;
  results: SerpResult[];
}

/**
 * Un candidato por slug de LinkedIn. Descarta lo que no es un perfil personal y los seeds.
 * Si el mismo perfil aparece varias veces, se queda con el snippet más largo.
 */
export function dedupeCandidates(batches: QueryResults[], excludeSlugs: string[] = []): Candidate[] {
  const excluded = new Set(excludeSlugs);
  const bySlug = new Map<string, Candidate>();

  for (const { query, results } of batches) {
    for (const result of results) {
      const profile = normalizeLinkedinUrl(result.link);
      if (!profile || excluded.has(profile.slug)) continue;

      const existing = bySlug.get(profile.slug);
      if (existing) {
        if (!existing.foundBy.includes(query)) existing.foundBy.push(query);
        if (result.snippet.length > existing.snippet.length) existing.snippet = result.snippet;
        continue;
      }

      const { fullName, headline } = parseSerpTitle(result.title);
      bySlug.set(profile.slug, {
        linkedinSlug: profile.slug,
        linkedinUrl: profile.url,
        fullName,
        headline,
        snippet: result.snippet,
        source: 'xray',
        foundBy: [query],
      });
    }
  }
  return [...bySlug.values()];
}
