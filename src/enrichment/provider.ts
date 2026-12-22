import type { Candidate } from '../domain/types';

/** Perfil completo traído de un proveedor B2B (People Data Labs, Coresignal). Fase 3. */
export interface EnrichedProfile {
  provider: string;
  fullName: string;
  headline: string;
  location: string;
  currentCompany: string;
  experience: Array<{ title: string; company: string; startDate?: string; endDate?: string }>;
  skills: string[];
  workEmail?: string;
  raw: unknown;
}

/**
 * Punto de enchufe del enriquecimiento. Se llama a pedido del recruiter, un candidato por vez,
 * solo si ya pasó el corte X-Ray. Devuelve null si el proveedor no tiene el perfil.
 */
export interface EnrichmentProvider {
  readonly name: string;
  enrich(candidate: Candidate): Promise<EnrichedProfile | null>;
}

/** Fase 1: no hay proveedor. */
export class NoEnrichment implements EnrichmentProvider {
  readonly name = 'none';
  async enrich(): Promise<EnrichedProfile | null> {
    return null;
  }
}
