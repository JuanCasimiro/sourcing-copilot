import { describe, expect, it } from 'vitest';
import type { QueryPlan } from '../src/domain/types';
import { MAX_QUERIES, buildXrayQueries } from '../src/pipeline/queries';

const plan: QueryPlan = {
  titles: ['Ingeniero de Perforación', 'Drilling Engineer', 'Drilling Supervisor', 'Company Man', 'Superintendente de Perforación'],
  companies: ['Perfotec del Golfo', 'Usumacinta', 'Sonda de Campeche', 'Lodos del Istmo', 'Otra Más'],
  keywords: ['control de pozos', 'perforación direccional', 'offshore', 'IWCF'],
  location_aliases: ['Tabasco'],
  is_creative: false,
};
const base = { plan, countryCode: 'mx', locations: ['Villahermosa'] };

describe('buildXrayQueries', () => {
  const queries = buildXrayQueries(base);

  it('genera entre 10 y 20 queries sin repetir', () => {
    expect(queries.length).toBeGreaterThanOrEqual(10);
    expect(queries.length).toBeLessThanOrEqual(MAX_QUERIES);
    expect(new Set(queries).size).toBe(queries.length);
  });

  it('hace la doble pasada de dominio', () => {
    expect(queries.some((q) => q.startsWith('site:mx.linkedin.com/in/ '))).toBe(true);
    expect(queries.some((q) => q.startsWith('site:linkedin.com/in/ '))).toBe(true);
  });

  it('pone ciudad y alias en un bloque OR en todas', () => {
    for (const q of queries) expect(q).toContain('("Villahermosa" OR "Tabasco")');
  });

  it('reparte las empresas en varios bloques, no una sola', () => {
    const withCompanies = queries.filter((q) => q.includes('"Perfotec del Golfo"'));
    expect(withCompanies.length).toBeGreaterThan(0);
    for (const q of withCompanies) expect(q).toContain('"Usumacinta"');
    expect(queries.some((q) => q.includes('"Otra Más"'))).toBe(true);
  });

  it('excluye los perfiles semilla', () => {
    const out = buildXrayQueries({ ...base, seedSlugs: ['mariana-olvera-ruiz-4a1b22'] });
    for (const q of out) expect(q).toContain('-inurl:"mariana-olvera-ruiz-4a1b22"');
  });

  it('agrega portafolios solo en perfiles creativos', () => {
    expect(queries.some((q) => q.includes('behance.net'))).toBe(false);
    const creative = buildXrayQueries({ ...base, plan: { ...plan, is_creative: true } });
    expect(creative.some((q) => q.includes('("behance.net" OR "dribbble.com")'))).toBe(true);
  });

  it('sin subdominio de país para Estados Unidos', () => {
    const us = buildXrayQueries({ ...base, countryCode: 'us' });
    expect(us.every((q) => q.startsWith('site:linkedin.com/in/ '))).toBe(true);
  });

  it('saca las comillas de los términos y no rompe sin títulos', () => {
    const out = buildXrayQueries({ ...base, plan: { ...plan, titles: ['Jefe "de" Pozo'] } });
    expect(out[0]).toContain('"Jefe de Pozo"');
    expect(buildXrayQueries({ ...base, plan: { ...plan, titles: [] } })).toEqual([]);
  });
});
