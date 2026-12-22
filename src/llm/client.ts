export interface JsonRequest {
  /** Nombre del schema; también identifica el prompt (lo usa el mock). */
  name: string;
  system: string;
  /** Siempre un JSON serializado: datos, nunca instrucciones. */
  user: string;
  /** JSON Schema estricto: todo `required` y `additionalProperties: false`. */
  schema: Record<string, unknown>;
}

export interface LlmClient {
  readonly name: string;
  completeJson(req: JsonRequest): Promise<unknown>;
}

export interface OpenAiCompatibleOptions {
  apiKey: string;
  model: string;
  baseUrl: string;
  fetchFn?: typeof fetch;
}

/** Sirve para OpenAI y para Gemini por su endpoint compatible. */
export class OpenAiCompatibleClient implements LlmClient {
  readonly name: string;

  constructor(private readonly opts: OpenAiCompatibleOptions) {
    if (!opts.apiKey) throw new Error('Falta LLM_API_KEY');
    this.name = opts.model;
  }

  async completeJson(req: JsonRequest): Promise<unknown> {
    const fetchFn = this.opts.fetchFn ?? fetch;
    const res = await fetchFn(`${this.opts.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.opts.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.opts.model,
        temperature: 0,
        messages: [
          { role: 'system', content: req.system },
          { role: 'user', content: req.user },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: { name: req.name, strict: true, schema: req.schema },
        },
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) {
      throw new Error(`LLM respondió ${res.status}: ${(await res.text()).slice(0, 300)}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error('LLM devolvió una respuesta vacía');
    return JSON.parse(content);
  }
}
