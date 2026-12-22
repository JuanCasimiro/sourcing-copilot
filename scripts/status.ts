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

const mode =
  config.serperApiKey && config.llmApiKey
    ? config.useMocks
      ? 'api-disabled'
      : 'api'
    : config.serperApiKey
      ? 'serper'
      : 'manual';
const explain = {
  api: 'Todo automático: npm run search -- runs/<carpeta>',
  'api-disabled':
    'Las dos claves están, pero USE_MOCKS no es 0: poné USE_MOCKS=0 en .env para usar los servicios reales.',
  serper:
    'Búsqueda con Serper lista: npm run fetch -- runs/<carpeta>. La evaluación la hace un agente de IA ' +
    '(no hace falta clave de LLM). Ver AGENTS.md.',
  manual:
    'Sin claves. Se puede usar igual con un agente de IA: él busca en Google con su navegador, o te pasa ' +
    'los links y pegás los resultados. Ver AGENTS.md. La demo (npm run demo) funciona siempre.',
};
console.log(`\nmode=${mode}\n${explain[mode]}`);
