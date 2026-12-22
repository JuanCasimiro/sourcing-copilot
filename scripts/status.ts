// Dice qué modo se puede usar con la configuración actual, sin mostrar ninguna clave.
//   npm run status
import { loadConfig } from '../src/config';

try {
  process.loadEnvFile();
} catch {
  // sin .env
}

const config = loadConfig();
const state = (value: string) => (value ? 'cargada' : 'falta');
console.log(`USE_MOCKS:      ${config.useMocks ? '1 (datos de ejemplo)' : '0 (servicios reales)'}`);
console.log(`SERPER_API_KEY: ${state(config.serperApiKey)}`);
console.log(`LLM_API_KEY:    ${state(config.llmApiKey)}  (modelo: ${config.llmModel})`);

const hasKeys = Boolean(config.serperApiKey && config.llmApiKey);
const mode = hasKeys && !config.useMocks ? 'api' : hasKeys ? 'api-disabled' : 'manual';
const explain = {
  api: 'Modo API listo: npm run search -- runs/<carpeta>',
  'api-disabled': 'Las claves están, pero USE_MOCKS no es 0: poné USE_MOCKS=0 en .env para usar los servicios reales.',
  manual:
    'Faltan claves: npm run search usaría datos de ejemplo. Para una vacante real queda el modo manual ' +
    '(npm run queries + búsqueda a mano o con un agente con navegador + npm run inbox). Ver AGENTS.md.',
};
console.log(`\nmode=${mode}\n${explain[mode]}`);
