export interface SearchJobInput {
  title: string;
  jdText: string;
  /** ISO de 2 letras en minúscula: "mx", "ar". Se usa como `gl` y como subdominio de LinkedIn. */
  countryCode: string;
  /** "es", "en". Se usa como `hl` y como idioma del borrador. */
  language: string;
  locations: string[];
  /** Hasta 3: URLs de LinkedIn o texto pegado de un perfil. */
  seedProfiles?: string[];
}

export interface ProfileDna {
  real_titles: string[];
  feeder_companies: string[];
  technical_keywords: string[];
  certifications: string[];
  location_patterns: string[];
}

/** Bloques que devuelve el LLM; las queries se arman en código a partir de esto. */
export interface QueryPlan {
  titles: string[];
  companies: string[];
  keywords: string[];
  location_aliases: string[];
  is_creative: boolean;
}

export interface SerpResult {
  title: string;
  link: string;
  snippet: string;
  position?: number;
}

export interface Candidate {
  linkedinSlug: string;
  linkedinUrl: string;
  fullName: string;
  headline: string;
  snippet: string;
  source: 'xray' | 'enrichment';
  /** Queries que lo encontraron (sirve para calibrar cuáles rinden). */
  foundBy: string[];
}

export type LocationMatch = 'high' | 'medium' | 'low';
export type ConfidenceLevel = 'full_data' | 'snippet_only';

/** exact = el puesto de la vacante; adjacent = función vecina de la misma área; none = otra cosa. */
export type RoleFit = 'exact' | 'adjacent' | 'none';
/** Pila de la bandeja. */
export type Tier = 'strong' | 'possible' | 'discard';

export interface KeywordEvidence {
  /** Una de las keywords objetivo. */
  keyword: string;
  /** Fragmento copiado del titular o el snippet que la respalda. */
  evidence: string;
}

export interface Evaluation {
  role_fit: RoleFit;
  /** Fragmento copiado del titular o el snippet que muestra el puesto. */
  role_evidence: string;
  match_location: LocationMatch;
  /** false si la ubicación sale de un trabajo que ya terminó. */
  location_is_current: boolean;
  detected_location: string;
  detected_company: string;
  detected_role: string;
  keyword_evidence: KeywordEvidence[];
  missing_info_flags: string[];
  confidence_level: ConfidenceLevel;
  fit_reasoning: string;
  outreach_draft: string;
}

export interface ScoredCandidate {
  candidate: Candidate;
  evaluation: Evaluation;
  score: number;
  tier: Tier;
}
