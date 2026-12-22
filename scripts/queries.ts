// Imprime las queries X-Ray de una corrida manual, para buscarlas a mano o con un agente con navegador.
//   npx tsx scripts/queries.ts runs/<carpeta>
// job.json trae: title, countryCode, locations y plan (titles, companies, keywords, location_aliases, is_creative).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { QueryPlan } from '../src/domain/types';
import { buildXrayQueries } from '../src/pipeline/queries';

const dir = process.argv[2];
if (!dir) throw new Error('Uso: npx tsx scripts/queries.ts runs/<carpeta>');
const job = JSON.parse(readFileSync(join(dir, 'job.json'), 'utf8')) as {
  countryCode?: string;
  locations: string[];
  plan?: QueryPlan;
};
if (!job.plan || !job.countryCode) throw new Error('job.json: faltan "plan" o "countryCode"');

const queries = buildXrayQueries({ plan: job.plan, countryCode: job.countryCode, locations: job.locations });
queries.forEach((q, i) => console.log(`${String(i + 1).padStart(2)}. ${q}`));
