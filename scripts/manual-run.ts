// Corrida manual: resultados de búsqueda y evaluaciones cargados a mano en una carpeta de runs/.
// El código del repo hace lo de siempre (deduplicar, verificar, puntuar) y arma la bandeja en HTML.
//   npx tsx scripts/manual-run.ts runs/<carpeta>
// La carpeta trae: job.json, serp.json (lista de { query, results }) y evaluations.json (por URL).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ScoredCandidate } from '../src/domain/types';
import { normalizeLinkedinUrl } from '../src/linkedin/normalize';
import { dedupeCandidates, type QueryResults } from '../src/pipeline/dedup';
import { computeScore, computeTier, verifyEvaluation } from '../src/pipeline/score';
import { parseEvaluation } from '../src/prompts/scoring';
import { renderInboxHtml } from '../src/report/inbox';

const dir = process.argv[2];
if (!dir) throw new Error('Uso: npx tsx scripts/manual-run.ts runs/<carpeta>');
const read = (name: string) => JSON.parse(readFileSync(join(dir, name), 'utf8'));

const job = read('job.json') as {
  title: string;
  locations: string[];
  /** Si falta, se usan las keywords del plan. */
  targetKeywords?: string[];
  plan?: { keywords: string[] };
  source?: string;
};
const targetKeywords = job.targetKeywords ?? job.plan?.keywords ?? [];
const serp = read('serp.json') as QueryResults[];
const rawEvaluations = read('evaluations.json') as Record<string, unknown>;

const evaluationBySlug = new Map<string, unknown>();
for (const [url, evaluation] of Object.entries(rawEvaluations)) {
  const slug = normalizeLinkedinUrl(url)?.slug;
  if (!slug) throw new Error(`evaluations.json: no es un perfil de LinkedIn: ${url}`);
  evaluationBySlug.set(slug, evaluation);
}

const candidates = dedupeCandidates(serp);
const missing: string[] = [];
const results: ScoredCandidate[] = [];
for (const candidate of candidates) {
  const raw = evaluationBySlug.get(candidate.linkedinSlug);
  if (!raw) {
    missing.push(candidate.linkedinSlug);
    continue;
  }
  const evaluation = verifyEvaluation(parseEvaluation(raw), candidate, targetKeywords);
  const score = computeScore(evaluation, targetKeywords.length);
  results.push({ candidate, evaluation, score, tier: computeTier(evaluation, score) });
}
results.sort((a, b) => b.score - a.score || a.candidate.linkedinSlug.localeCompare(b.candidate.linkedinSlug));

const rawCount = serp.reduce((n, b) => n + b.results.length, 0);
console.log(`${serp.length} queries · ${rawCount} resultados · ${candidates.length} perfiles únicos · ${results.length} evaluados`);
if (missing.length) console.log('Sin evaluación:', missing.join(', '));
for (const r of results) console.log(String(r.score).padStart(4), r.tier.padEnd(8), r.candidate.fullName, '—', r.evaluation.detected_role);

const html = renderInboxHtml({
  title: job.title,
  locations: job.locations,
  results,
  searches: serp.length,
  rawResults: rawCount,
  note: job.source,
});

const outFile = join(dir, 'bandeja.html');
writeFileSync(outFile, html, 'utf8');
console.log('→', outFile);
