import type {
  Candidate,
  ProfileDna,
  QueryPlan,
  ScoredCandidate,
  SearchJobInput,
} from '../domain/types';
import { normalizeLinkedinUrl } from '../linkedin/normalize';
import type { LlmClient } from '../llm/client';
import { buildDnaRequest, parseDna } from '../prompts/dna';
import { buildQueryPlanRequest, parseQueryPlan } from '../prompts/queries';
import { buildScoringRequest, parseEvaluation } from '../prompts/scoring';
import type { SearchProvider } from '../search/provider';
import { mapLimit, uniq } from '../text';
import { dedupeCandidates, type QueryResults } from './dedup';
import { buildXrayQueries } from './queries';
import { computeScore, computeTier, verifyEvaluation } from './score';

export interface PipelineDeps {
  search: SearchProvider;
  llm: LlmClient;
  /** Llamadas simultáneas a Serper y al LLM. */
  concurrency?: number;
}

export interface PipelineFailure {
  stage: 'seed' | 'search' | 'scoring';
  item: string;
  error: string;
}

export interface PipelineResult {
  dna: ProfileDna | null;
  plan: QueryPlan;
  queries: string[];
  /** Ordenados por score descendente. */
  results: ScoredCandidate[];
  stats: {
    searchCalls: number;
    rawResults: number;
    uniqueCandidates: number;
    llmCalls: number;
  };
  /** Lo que falló sin frenar la corrida. */
  failures: PipelineFailure[];
}

const MAX_SEEDS = 3;

export async function runSourcingPipeline(
  job: SearchJobInput,
  deps: PipelineDeps,
): Promise<PipelineResult> {
  const { search, llm } = deps;
  const concurrency = deps.concurrency ?? 4;
  const failures: PipelineFailure[] = [];
  let searchCalls = 0;
  let llmCalls = 0;
  const gl = job.countryCode.toLowerCase();
  const hl = job.language.toLowerCase();

  // Paso A — ADN de los perfiles semilla
  const seedSlugs: string[] = [];
  const seedTexts: string[] = [];
  for (const seed of (job.seedProfiles ?? []).slice(0, MAX_SEEDS)) {
    const profile = /\s/.test(seed.trim()) ? null : normalizeLinkedinUrl(seed);
    if (!profile) {
      if (seed.trim()) seedTexts.push(seed.trim());
      continue;
    }
    seedSlugs.push(profile.slug);
    try {
      searchCalls++;
      const hits = await search.search({ query: `"linkedin.com/in/${profile.slug}"`, gl, hl });
      const hit = hits.find((h) => normalizeLinkedinUrl(h.link)?.slug === profile.slug);
      if (hit) seedTexts.push(`${hit.title}\n${hit.snippet}`);
      else failures.push({ stage: 'seed', item: seed, error: 'Google no devolvió ese perfil: pegar el texto del perfil' });
    } catch (e) {
      failures.push({ stage: 'seed', item: seed, error: errorText(e) });
    }
  }

  let dna: ProfileDna | null = null;
  if (seedTexts.length > 0) {
    llmCalls++;
    dna = parseDna(
      await llm.completeJson(
        buildDnaRequest({ jobTitle: job.title, jdText: job.jdText, seedTexts }),
      ),
    );
  }

  // Paso B — plan de búsqueda (LLM) y matriz de queries (código)
  llmCalls++;
  const plan = parseQueryPlan(
    await llm.completeJson(
      buildQueryPlanRequest({
        jobTitle: job.title,
        jdText: job.jdText,
        countryCode: gl,
        language: hl,
        locations: job.locations,
        dna,
      }),
    ),
  );
  const queries = buildXrayQueries({
    plan,
    countryCode: gl,
    locations: job.locations,
    seedSlugs,
  });

  // Paso C — ejecución y deduplicación
  const batches = await mapLimit(queries, concurrency, async (query): Promise<QueryResults> => {
    try {
      searchCalls++;
      return { query, results: await search.search({ query, gl, hl, num: 10 }) };
    } catch (e) {
      failures.push({ stage: 'search', item: query, error: errorText(e) });
      return { query, results: [] };
    }
  });
  const candidates = dedupeCandidates(batches, seedSlugs);

  // Paso D — rúbrica (LLM) y puntaje (código)
  const targetKeywords = uniq([...plan.keywords, ...(dna?.certifications ?? [])]);
  const scoringJob = {
    jobTitle: job.title,
    jdText: job.jdText,
    language: hl,
    locations: job.locations,
    targetKeywords,
  };
  const scored = await mapLimit(
    candidates,
    concurrency,
    async (candidate: Candidate): Promise<ScoredCandidate | null> => {
      try {
        llmCalls++;
        const raw = await llm.completeJson(buildScoringRequest(scoringJob, candidate));
        const evaluation = verifyEvaluation(parseEvaluation(raw), candidate, targetKeywords);
        const score = computeScore(evaluation, targetKeywords.length);
        return { candidate, evaluation, score, tier: computeTier(evaluation, score) };
      } catch (e) {
        failures.push({ stage: 'scoring', item: candidate.linkedinUrl, error: errorText(e) });
        return null;
      }
    },
  );

  const results = scored
    .filter((r): r is ScoredCandidate => r !== null)
    .sort((a, b) => b.score - a.score || a.candidate.linkedinSlug.localeCompare(b.candidate.linkedinSlug));

  return {
    dna,
    plan,
    queries,
    results,
    stats: {
      searchCalls,
      rawResults: batches.reduce((n, b) => n + b.results.length, 0),
      uniqueCandidates: candidates.length,
      llmCalls,
    },
    failures,
  };
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
