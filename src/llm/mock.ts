import type { JsonRequest, LlmClient } from './client';
import { fold } from '../text';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler = (payload: any) => unknown;

/**
 * LLM simulado: sin red ni costo. Responde por nombre de prompt con reglas simples,
 * suficientes para recorrer el pipeline entero. No sirve para medir calidad de prompts.
 */
export class MockLlmClient implements LlmClient {
  readonly name = 'mock';
  readonly calls: JsonRequest[] = [];

  constructor(private readonly handlers: Record<string, Handler> = {}) {}

  async completeJson(req: JsonRequest): Promise<unknown> {
    this.calls.push(req);
    const handler = this.handlers[req.name] ?? DEFAULTS[req.name];
    if (!handler) throw new Error(`MockLlmClient: no hay respuesta para "${req.name}"`);
    return handler(JSON.parse(req.user));
  }
}

const DEFAULTS: Record<string, Handler> = {
  profile_dna: (p) => ({
    real_titles: [p.job_title],
    feeder_companies: [],
    technical_keywords: [],
    certifications: [],
    location_patterns: [],
  }),

  query_plan: (p) => ({
    titles: [p.job_title, ...(p.dna?.real_titles ?? [])],
    companies: p.dna?.feeder_companies ?? [],
    keywords: p.dna?.technical_keywords ?? [],
    location_aliases: p.dna?.location_patterns ?? [],
    is_creative: /dise[ñn]|design|ux|ui\b|ilustra/i.test(p.job_title),
  }),

  candidate_evaluation: (p) => {
    const text = fold(`${p.candidate.headline} ${p.candidate.snippet}`);
    const titleWords = fold(p.job.title)
      .split(/\W+/)
      .filter((w: string) => w.length > 4)
      .map((w: string) => w.slice(0, -1)); // sin la última letra: "ingeniera" coincide con "ingeniero"
    const headline = fold(String(p.candidate.headline));
    const roleFit = titleWords.every((w: string) => headline.includes(w))
      ? 'exact'
      : titleWords.some((w: string) => text.includes(w))
        ? 'adjacent'
        : 'none';
    const matchRole = roleFit !== 'none';
    const location = (p.job.locations as string[]).find((l) => text.includes(fold(l))) ?? '';
    const [role = '', company = ''] = String(p.candidate.headline).split(' - ');
    return {
      role_fit: roleFit,
      role_evidence: matchRole ? String(p.candidate.headline) : '',
      match_location: location ? 'high' : 'low',
      location_is_current: true,
      detected_location: location,
      detected_company: company,
      detected_role: role,
      keyword_evidence: (p.job.target_keywords as string[])
        .filter((k) => text.includes(fold(k)))
        .map((k) => ({ keyword: k, evidence: k })),
      missing_info_flags: ['years_of_experience_not_visible'],
      confidence_level: 'snippet_only',
      fit_reasoning: matchRole ? `Puesto visible: ${role}.` : 'El puesto visible no coincide.',
      outreach_draft: matchRole
        ? `Hola ${String(p.candidate.full_name).split(' ')[0]}, vi tu perfil como ${role} y me gustaría contarte de una búsqueda.`
        : '',
    };
  },
};
