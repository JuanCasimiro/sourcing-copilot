// Corre el pipeline entero y lo imprime. Con USE_MOCKS=1 (default) no usa red ni créditos.
import { createProviders, loadConfig } from '../src/config';
import type { SearchJobInput } from '../src/domain/types';
import { MockLlmClient } from '../src/llm/mock';
import { runSourcingPipeline } from '../src/pipeline/run';

try {
  process.loadEnvFile();
} catch {
  // sin .env: se usan los defaults (mocks)
}

const job: SearchJobInput = {
  title: 'Ingeniero de Perforación',
  jdText:
    'Ingeniero/a de perforación para operaciones terrestres y marinas en el sureste de México. ' +
    'Diseño de pozos, control de pozos, fluidos de perforación. Deseable certificación IWCF.',
  countryCode: 'mx',
  language: 'es',
  locations: ['Villahermosa', 'Ciudad del Carmen'],
  seedProfiles: [
    'Ingeniero de Perforación Sr. en Perfotec del Golfo · Villahermosa, Tabasco. ' +
      'Control de pozos, perforación direccional, IWCF nivel 4.',
  ],
};

const config = loadConfig();
const providers = createProviders(config);

// En modo mock, un ADN y un plan más ricos que los defaults para que la matriz se vea completa.
if (config.useMocks) {
  providers.llm = new MockLlmClient({
    profile_dna: () => ({
      real_titles: ['Ingeniero de Perforación', 'Drilling Engineer', 'Drilling Supervisor'],
      feeder_companies: ['Perfotec del Golfo'],
      technical_keywords: ['control de pozos', 'perforación direccional'],
      certifications: ['IWCF'],
      location_patterns: ['Tabasco'],
    }),
    query_plan: () => ({
      titles: ['Ingeniero de Perforación', 'Drilling Engineer', 'Drilling Supervisor', 'Company Man', 'Superintendente de Perforación'],
      companies: ['Perfotec del Golfo', 'Servicios Petroleros Usumacinta', 'Energía Sonda de Campeche', 'Lodos y Servicios del Istmo'],
      keywords: ['control de pozos', 'perforación direccional', 'fluidos de perforación', 'offshore'],
      location_aliases: ['Tabasco', 'Campeche'],
      is_creative: false,
    }),
  });
}

const out = await runSourcingPipeline(job, providers);

console.log(`\nBúsqueda: ${providers.search.name} · LLM: ${providers.llm.name}`);
console.log(`\n${out.queries.length} queries:`);
out.queries.forEach((q, i) => console.log(`  ${String(i + 1).padStart(2)}. ${q}`));
console.log('\nStats:', out.stats);
if (out.failures.length) console.log('Fallas:', out.failures);
console.log('\nBandeja:');
for (const r of out.results) {
  const e = r.evaluation;
  console.log(
    `  ${String(r.score).padStart(3)} ${r.tier.padEnd(8)} ${r.candidate.fullName} — ${r.candidate.headline}\n` +
      `       ${r.candidate.linkedinUrl}\n` +
      `       ubicación: ${e.detected_location || '—'} (${e.match_location}) · keywords: ${e.keyword_evidence.map((k) => k.keyword).join(', ') || '—'}\n` +
      `       ${e.outreach_draft || '(sin borrador)'}`,
  );
}
