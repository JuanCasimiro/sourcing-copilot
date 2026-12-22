import type { Candidate, Evaluation, KeywordEvidence, Tier } from '../domain/types';
import { fold } from '../text';

/** Pesos de la fórmula. Se calibran acá, no en el prompt. */
export const WEIGHTS = {
  role: { exact: 40, adjacent: 25, none: 0 },
  location: { high: 25, medium: 12, low: 0 },
  keywordsMax: 25,
  /** Con esta cantidad de keywords encontradas ya se lleva el máximo. */
  keywordsForMax: 5,
  confidence: { full_data: 10, snippet_only: 5 },
  missingFlagPenalty: 2,
  missingFlagPenaltyMax: 6,
  /** Tope cuando el puesto no coincide: nunca queda arriba de uno que sí. */
  capWithoutRole: 25,
} as const;

/**
 * Corte de las pilas de la bandeja. 65 = puesto exacto en la zona pedida con hasta dos datos
 * faltantes, o puesto vecino en la zona con dos requisitos a la vista. Es un valor inicial:
 * se ajusta cuando una headhunter ordene perfiles a mano.
 */
export const TIERS = { strongFrom: 65 } as const;

const MIN_EVIDENCE_LENGTH = 3;
const squash = (text: string) => fold(text).replace(/\s+/g, ' ').trim();

/**
 * Corrige la evaluación con lo que se puede comprobar en código:
 * - el puesto y cada keyword solo cuentan si la evidencia citada está literal en el titular o el snippet;
 * - una keyword solo cuenta si es una de las pedidas, una vez;
 * - una ubicación que sale de un trabajo terminado no pasa de "medium";
 * - no hay borrador si el puesto no coincide.
 */
export function verifyEvaluation(
  evaluation: Evaluation,
  candidate: Candidate,
  targetKeywords: string[],
): Evaluation {
  const text = squash(`${candidate.headline} ${candidate.snippet}`);
  const quoted = (evidence: string) => {
    const e = squash(evidence);
    return e.length >= MIN_EVIDENCE_LENGTH && text.includes(e);
  };

  const roleOk = evaluation.role_fit !== 'none' && quoted(evaluation.role_evidence);

  const targets = new Map(targetKeywords.map((k) => [squash(k), k]));
  const seen = new Set<string>();
  const keywordEvidence: KeywordEvidence[] = [];
  for (const item of evaluation.keyword_evidence) {
    const key = squash(item.keyword);
    const keyword = targets.get(key);
    if (!keyword || seen.has(key) || !quoted(item.evidence)) continue;
    seen.add(key);
    keywordEvidence.push({ keyword, evidence: item.evidence });
  }

  return {
    ...evaluation,
    role_fit: roleOk ? evaluation.role_fit : 'none',
    role_evidence: roleOk ? evaluation.role_evidence : '',
    match_location:
      evaluation.match_location === 'high' && !evaluation.location_is_current
        ? 'medium'
        : evaluation.match_location,
    keyword_evidence: keywordEvidence,
    outreach_draft: roleOk ? evaluation.outreach_draft : '',
  };
}

/** Puntaje 0–100 a partir de la rúbrica. Misma entrada, mismo puntaje. */
export function computeScore(evaluation: Evaluation, targetKeywordCount: number): number {
  const w = WEIGHTS;
  const needed = Math.max(1, Math.min(targetKeywordCount, w.keywordsForMax));
  const keywordRatio = Math.min(evaluation.keyword_evidence.length, needed) / needed;
  const penalty = Math.min(
    evaluation.missing_info_flags.length * w.missingFlagPenalty,
    w.missingFlagPenaltyMax,
  );

  let score =
    w.role[evaluation.role_fit] +
    w.location[evaluation.match_location] +
    keywordRatio * w.keywordsMax +
    w.confidence[evaluation.confidence_level] -
    penalty;

  if (evaluation.role_fit === 'none') score = Math.min(score, w.capWithoutRole);
  return Math.round(Math.max(0, Math.min(100, score)));
}

/** Pila de la bandeja: descartar si el puesto no coincide; si no, fuerte o posible según el puntaje. */
export function computeTier(evaluation: Evaluation, score: number): Tier {
  if (evaluation.role_fit === 'none') return 'discard';
  return score >= TIERS.strongFrom ? 'strong' : 'possible';
}
