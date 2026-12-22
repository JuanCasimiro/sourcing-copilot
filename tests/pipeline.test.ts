import { describe, expect, it } from 'vitest';
import type { SearchJobInput, SerpResult } from '../src/domain/types';
import { MockLlmClient } from '../src/llm/mock';
import { dedupeCandidates } from '../src/pipeline/dedup';
import { runSourcingPipeline } from '../src/pipeline/run';
import { MockSearchProvider } from '../src/search/mock';
import type { SearchParams, SearchProvider } from '../src/search/provider';
import { SerperClient } from '../src/search/serper';

const job: SearchJobInput = {
  title: 'Ingeniero de Perforación',
  jdText: 'Perforación en el sureste de México.',
  countryCode: 'MX',
  language: 'es',
  locations: ['Villahermosa'],
};

const richPlan = () => ({
  titles: ['Ingeniero de Perforación', 'Drilling Engineer', 'Drilling Supervisor', 'Company Man'],
  companies: ['Perfotec del Golfo', 'Usumacinta'],
  keywords: ['control de pozos', 'IWCF'],
  location_aliases: ['Tabasco'],
  is_creative: false,
});

describe('dedupeCandidates', () => {
  const r = (link: string, snippet = 's'): SerpResult => ({ title: 'Ana Ruiz - Geóloga | LinkedIn', link, snippet });

  it('une variantes de la misma URL, guarda el snippet más largo y qué queries lo encontraron', () => {
    const out = dedupeCandidates([
      { query: 'q1', results: [r('https://mx.linkedin.com/in/ana-ruiz', 'corto')] },
      { query: 'q2', results: [r('https://www.linkedin.com/in/Ana-Ruiz/?trk=x', 'snippet más largo'), r('https://www.linkedin.com/company/acme')] },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      linkedinSlug: 'ana-ruiz',
      linkedinUrl: 'https://www.linkedin.com/in/ana-ruiz/',
      fullName: 'Ana Ruiz',
      headline: 'Geóloga',
      snippet: 'snippet más largo',
      foundBy: ['q1', 'q2'],
    });
  });

  it('deja afuera los perfiles semilla', () => {
    expect(dedupeCandidates([{ query: 'q', results: [r('https://mx.linkedin.com/in/ana-ruiz')] }], ['ana-ruiz'])).toEqual([]);
  });
});

describe('runSourcingPipeline (con mocks)', () => {
  it('recorre el flujo entero y evalúa cada perfil una sola vez', async () => {
    const search = new MockSearchProvider();
    const llm = new MockLlmClient({ query_plan: richPlan });
    const out = await runSourcingPipeline(job, { search, llm });

    expect(out.dna).toBeNull();
    expect(out.queries.length).toBeGreaterThanOrEqual(6);
    expect(search.calls).toHaveLength(out.queries.length);
    expect(search.calls.every((c) => c.gl === 'mx' && c.hl === 'es')).toBe(true);

    // 9 fixtures: 1 página de empresa y 1 duplicado → 7 perfiles únicos
    expect(out.stats.uniqueCandidates).toBe(7);
    expect(out.stats.rawResults).toBeGreaterThan(7);
    const scoringCalls = llm.calls.filter((c) => c.name === 'candidate_evaluation');
    expect(scoringCalls).toHaveLength(7);
    expect(out.stats.llmCalls).toBe(8);

    const scores = out.results.map((r) => r.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    // Los dos de Villahermosa con control de pozos + IWCF: gana la que tiene el puesto exacto.
    expect(out.results.slice(0, 2).map((r) => [r.candidate.linkedinSlug, r.evaluation.role_fit])).toEqual([
      ['mariana-olvera-ruiz-4a1b22', 'exact'],
      ['héctor-zavala-cruz', 'adjacent'],
    ]);
    expect(out.results[0]?.tier).toBe('strong');
    const designer = out.results.find((r) => r.candidate.linkedinSlug === 'laura-tellez-dg');
    expect(designer?.score).toBeLessThanOrEqual(25);
    expect(designer?.evaluation.outreach_draft).toBe('');
    expect(out.failures).toEqual([]);
  });

  it('usa los seeds: texto pegado al ADN, URL excluida de queries y de resultados', async () => {
    const search = new MockSearchProvider();
    const llm = new MockLlmClient({ query_plan: richPlan });
    const out = await runSourcingPipeline(
      {
        ...job,
        seedProfiles: [
          'Ingeniero de Perforación Sr. en Perfotec del Golfo, Villahermosa',
          'https://mx.linkedin.com/in/ernesto-camacho-lira?trk=abc',
        ],
      },
      { search, llm },
    );

    expect(out.dna).not.toBeNull();
    const dnaCall = llm.calls.find((c) => c.name === 'profile_dna');
    expect(JSON.parse(dnaCall!.user).seeds.length).toBeGreaterThanOrEqual(1);
    expect(out.queries.every((q) => q.includes('-inurl:"ernesto-camacho-lira"'))).toBe(true);
    expect(out.results.some((r) => r.candidate.linkedinSlug === 'ernesto-camacho-lira')).toBe(false);
  });

  it('una query o una evaluación que falla no tira la corrida', async () => {
    let n = 0;
    const inner = new MockSearchProvider();
    const flaky: SearchProvider = {
      name: 'flaky',
      search: (p: SearchParams) => (n++ === 0 ? Promise.reject(new Error('429')) : inner.search(p)),
    };
    let evals = 0;
    const llm = new MockLlmClient({
      query_plan: richPlan,
      candidate_evaluation: () => {
        if (evals++ === 0) return { role_fit: 'sí' }; // salida inválida
        return {
          role_fit: 'exact', role_evidence: '', match_location: 'low', location_is_current: true,
          detected_location: '', detected_company: '', detected_role: '', keyword_evidence: [], missing_info_flags: [],
          confidence_level: 'snippet_only', fit_reasoning: '', outreach_draft: 'hola',
        };
      },
    });
    const out = await runSourcingPipeline(job, { search: flaky, llm, concurrency: 1 });

    expect(out.failures.map((f) => f.stage).sort()).toEqual(['scoring', 'search']);
    expect(out.results.length).toBe(out.stats.uniqueCandidates - 1);
  });
});

describe('SerperClient', () => {
  it('manda la query con gl/hl y mapea los resultados orgánicos', async () => {
    let sent: { url: string; init: RequestInit } | undefined;
    const fakeFetch = (async (url: string, init: RequestInit) => {
      sent = { url, init };
      return new Response(JSON.stringify({ organic: [{ title: 't', link: 'https://mx.linkedin.com/in/a', snippet: 's', position: 1 }, { title: 'sin link' }] }));
    }) as unknown as typeof fetch;

    const out = await new SerperClient('clave-de-prueba', fakeFetch).search({ query: 'site:linkedin.com/in/ "x"', gl: 'mx', hl: 'es' });

    expect(sent?.url).toBe('https://google.serper.dev/search');
    expect(JSON.parse(String(sent?.init.body))).toEqual({ q: 'site:linkedin.com/in/ "x"', gl: 'mx', hl: 'es', num: 10 });
    expect(out).toEqual([{ title: 't', link: 'https://mx.linkedin.com/in/a', snippet: 's', position: 1 }]);
  });

  it('falla con mensaje claro si Serper devuelve error o falta la clave', async () => {
    const fail = (async () => new Response('Unauthorized', { status: 403 })) as unknown as typeof fetch;
    await expect(new SerperClient('k', fail).search({ query: 'q', gl: 'mx', hl: 'es' })).rejects.toThrow('403');
    expect(() => new SerperClient('')).toThrow('SERPER_API_KEY');
  });
});
