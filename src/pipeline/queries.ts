import type { QueryPlan } from '../domain/types';
import { chunk, uniq } from '../text';

export const MAX_QUERIES = 20;
const GLOBAL_DOMAIN = 'site:linkedin.com/in/';
const PORTFOLIO_BLOCK = '("behance.net" OR "dribbble.com")';

const quote = (term: string) => `"${term.replace(/"/g, '').trim()}"`;

function orBlock(terms: string[]): string {
  if (terms.length === 0) return '';
  if (terms.length === 1) return quote(terms[0] as string);
  return `(${terms.map(quote).join(' OR ')})`;
}

export interface QueryMatrixInput {
  plan: QueryPlan;
  countryCode: string;
  locations: string[];
  /** Slugs de los perfiles semilla: se excluyen de cada query. */
  seedSlugs?: string[];
}

/**
 * Arma la matriz de queries X-Ray. Por cada grupo de títulos:
 *   1. subdominio del país (site:mx.linkedin.com/in/) + ubicación
 *   2. dominio global + ubicación
 *   3. dominio global + empresas del sector + ubicación
 *   4. dominio global + términos técnicos + ubicación
 *   5. (perfiles creativos) dominio global + portafolio + ubicación
 * Bloques cortos a propósito: Google ignora lo que pasa de ~32 palabras.
 */
export function buildXrayQueries(input: QueryMatrixInput): string[] {
  const { plan } = input;
  const titleGroups = chunk(uniq(plan.titles).slice(0, 8), 2);
  if (titleGroups.length === 0) return [];

  const location = orBlock(uniq([...input.locations, ...plan.location_aliases]).slice(0, 4));
  const companyGroups = chunk(uniq(plan.companies).slice(0, 12), 4);
  const keywordGroups = chunk(uniq(plan.keywords).slice(0, 9), 3);
  const exclusions = (input.seedSlugs ?? []).map((slug) => `-inurl:"${slug}"`).join(' ');

  const cc = input.countryCode.trim().toLowerCase();
  // Estados Unidos no tiene subdominio propio: sus perfiles viven en www.
  const localDomain = /^[a-z]{2}$/.test(cc) && cc !== 'us' ? `site:${cc}.linkedin.com/in/` : null;

  const queries: string[] = [];
  const add = (...parts: string[]) =>
    queries.push([...parts, exclusions].filter(Boolean).join(' '));

  titleGroups.forEach((group, i) => {
    const titles = orBlock(group);
    if (localDomain) add(localDomain, titles, location);
    add(GLOBAL_DOMAIN, titles, location);
    if (companyGroups.length) {
      add(GLOBAL_DOMAIN, titles, orBlock(companyGroups[i % companyGroups.length] ?? []), location);
    }
    if (keywordGroups.length) {
      add(GLOBAL_DOMAIN, titles, orBlock(keywordGroups[i % keywordGroups.length] ?? []), location);
    }
    if (plan.is_creative) add(GLOBAL_DOMAIN, titles, PORTFOLIO_BLOCK, location);
  });

  return [...new Set(queries)].slice(0, MAX_QUERIES);
}
