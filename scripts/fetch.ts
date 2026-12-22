// Corre las queries de una carpeta con Serper y guarda los resultados en serp.json.
// Solo necesita SERPER_API_KEY: la evaluación la hace después un agente (o una persona).
//   npm run fetch -- runs/<carpeta> [cantidad de queries]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig } from '../src/config';
import type { QueryPlan } from '../src/domain/types';
import type { QueryResults } from '../src/pipeline/dedup';
import { buildXrayQueries } from '../src/pipeline/queries';
import { SerperClient, isGoogleRedirect } from '../src/search/serper';

try {
  process.loadEnvFile();
} catch {
  // sin .env
}

const dir = process.argv[2];
if (!dir) throw new Error('Uso: npm run fetch -- runs/<carpeta> [cantidad de queries]');
const job = JSON.parse(readFileSync(join(dir, 'job.json'), 'utf8')) as {
  countryCode?: string;
  language?: string;
  locations: string[];
  plan?: QueryPlan;
};
if (!job.plan || !job.countryCode) throw new Error('job.json: faltan "plan" o "countryCode"');

const config = loadConfig();
if (!config.serperApiKey) throw new Error('Falta SERPER_API_KEY en .env. Corré: npm run status');

const all = buildXrayQueries({ plan: job.plan, countryCode: job.countryCode, locations: job.locations });
const limit = Number(process.argv[3]) || all.length;
const queries = all.slice(0, limit);
console.log(`${queries.length} de ${all.length} queries · ${queries.length} créditos de Serper`);

const client = new SerperClient(config.serperApiKey);
const serp: QueryResults[] = [];
for (const query of queries) {
  try {
    const results = await client.search({ query, gl: job.countryCode, hl: job.language ?? 'es', num: 10 });
    serp.push({ query, results });
    const unresolved = results.filter((r) => isGoogleRedirect(r.link)).length;
    console.log(
      `  ${String(results.length).padStart(2)} resultados${unresolved ? ` (${unresolved} con link sin resolver)` : ''} · ${query}`,
    );
  } catch (e) {
    console.log(`  FALLÓ · ${query}\n         ${e instanceof Error ? e.message : String(e)}`);
  }
}

const outFile = join(dir, 'serp.json');
writeFileSync(outFile, JSON.stringify(serp, null, 2), 'utf8');
console.log('→', outFile);
