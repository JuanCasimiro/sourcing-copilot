// Corre una vacante real de punta a punta con los proveedores configurados en .env.
//   npm run search -- runs/<carpeta>
// La carpeta trae job.json: { title, jdText, countryCode, language, locations, seedProfiles? }.
// Deja results.json y bandeja.html en la misma carpeta (runs/ está fuera de git).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createProviders, loadConfig } from '../src/config';
import type { SearchJobInput } from '../src/domain/types';
import { runSourcingPipeline } from '../src/pipeline/run';
import { renderInboxHtml } from '../src/report/inbox';

try {
  process.loadEnvFile();
} catch {
  // sin .env: mocks
}

const dir = process.argv[2];
if (!dir) throw new Error('Uso: npm run search -- runs/<carpeta>');
const job = JSON.parse(readFileSync(join(dir, 'job.json'), 'utf8')) as SearchJobInput;
for (const field of ['title', 'jdText', 'countryCode', 'language', 'locations'] as const) {
  if (!job[field] || job[field].length === 0) throw new Error(`job.json: falta "${field}"`);
}

const config = loadConfig();
if (!config.useMocks && !(config.serperApiKey && config.llmApiKey)) {
  throw new Error('USE_MOCKS=0 pero falta SERPER_API_KEY o LLM_API_KEY en .env. Corré: npm run status');
}
if (config.useMocks) {
  console.log('AVISO: USE_MOCKS activo. Los candidatos son de ejemplo, no salen de esta vacante.');
}

const providers = createProviders(config);
const out = await runSourcingPipeline(job, providers);

console.log(`Búsqueda: ${providers.search.name} · LLM: ${providers.llm.name}`);
console.log(out.stats);
const count = (tier: string) => out.results.filter((r) => r.tier === tier).length;
console.log(`Fuertes ${count('strong')} · Posibles ${count('possible')} · Para descartar ${count('discard')}`);
if (out.failures.length) console.log(`Fallas (${out.failures.length}):`, out.failures);

writeFileSync(join(dir, 'results.json'), JSON.stringify(out, null, 2), 'utf8');
const outFile = join(dir, 'bandeja.html');
writeFileSync(
  outFile,
  renderInboxHtml({
    title: job.title,
    locations: job.locations,
    results: out.results,
    searches: out.stats.searchCalls,
    rawResults: out.stats.rawResults,
    note: config.useMocks
      ? 'Datos de ejemplo: personas y empresas inventadas.'
      : `Búsqueda: ${providers.search.name} · Evaluación: ${config.llmModel}`,
  }),
  'utf8',
);
console.log('→', outFile);
