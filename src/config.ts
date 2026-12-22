import { OpenAiCompatibleClient, type LlmClient } from './llm/client';
import { MockLlmClient } from './llm/mock';
import { MockSearchProvider } from './search/mock';
import type { SearchProvider } from './search/provider';
import { SerperClient } from './search/serper';

export interface AppConfig {
  useMocks: boolean;
  serperApiKey: string;
  llmApiKey: string;
  llmBaseUrl: string;
  llmModel: string;
  databaseUrl: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    // Sin USE_MOCKS definido se usan mocks: nunca se gastan créditos por descuido.
    useMocks: (env.USE_MOCKS ?? '1') !== '0',
    serperApiKey: env.SERPER_API_KEY ?? '',
    llmApiKey: env.LLM_API_KEY ?? '',
    llmBaseUrl: env.LLM_BASE_URL || 'https://api.openai.com/v1',
    llmModel: env.LLM_MODEL || 'gpt-4o-mini',
    databaseUrl: env.DATABASE_URL ?? '',
  };
}

export function createProviders(config: AppConfig): { search: SearchProvider; llm: LlmClient } {
  if (config.useMocks) {
    return { search: new MockSearchProvider(), llm: new MockLlmClient() };
  }
  return {
    search: new SerperClient(config.serperApiKey),
    llm: new OpenAiCompatibleClient({
      apiKey: config.llmApiKey,
      baseUrl: config.llmBaseUrl,
      model: config.llmModel,
    }),
  };
}
