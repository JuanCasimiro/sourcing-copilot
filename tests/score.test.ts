import { describe, expect, it } from 'vitest';
import type { Candidate, Evaluation } from '../src/domain/types';
import { computeScore, computeTier, verifyEvaluation } from '../src/pipeline/score';

const TARGETS = ['control de pozos', 'IWCF', 'perforación direccional', 'offshore'];
const kw = (...keywords: string[]) => keywords.map((keyword) => ({ keyword, evidence: keyword }));

const evaluation: Evaluation = {
  role_fit: 'exact',
  role_evidence: 'Ingeniera de Perforación',
  match_location: 'high',
  location_is_current: true,
  detected_location: 'Villahermosa',
  detected_company: 'Perfotec del Golfo',
  detected_role: 'Ingeniera de Perforación',
  keyword_evidence: kw('control de pozos', 'IWCF'),
  missing_info_flags: ['years_of_experience_not_visible'],
  confidence_level: 'snippet_only',
  fit_reasoning: '',
  outreach_draft: 'Hola Mariana',
};

const candidate: Candidate = {
  linkedinSlug: 'x',
  linkedinUrl: 'https://www.linkedin.com/in/x/',
  fullName: 'Mariana Olvera',
  headline: 'Ingeniera de Perforación - Perfotec del Golfo',
  snippet: 'Villahermosa. Diseño  direccional de pozos, CONTROL DE POZOS. Certificación IWCF.',
  source: 'xray',
  foundBy: [],
};

describe('computeScore', () => {
  it('aplica la fórmula: 40 + 25 + 2/4 de 25 + 5 − 2', () => {
    expect(computeScore(evaluation, 4)).toBe(81); // 80,5 redondeado
  });

  it('es determinístico', () => {
    expect(computeScore(evaluation, 4)).toBe(computeScore({ ...evaluation }, 4));
  });

  it('un puesto vecino vale 15 puntos menos que el exacto', () => {
    const exact = computeScore({ ...evaluation, keyword_evidence: [] }, 4);
    expect(computeScore({ ...evaluation, keyword_evidence: [], role_fit: 'adjacent' }, 4)).toBe(exact - 15);
  });

  it('sin coincidencia de puesto nunca pasa de 25', () => {
    const s = computeScore({ ...evaluation, role_fit: 'none', keyword_evidence: kw('a', 'b', 'c', 'd', 'e') }, 5);
    expect(s).toBe(25);
  });

  it('el máximo con solo el snippet es 95 y con datos completos 100', () => {
    const full = { ...evaluation, keyword_evidence: kw('a', 'b', 'c', 'd', 'e'), missing_info_flags: [] };
    expect(computeScore(full, 9)).toBe(95);
    expect(computeScore({ ...full, confidence_level: 'full_data' }, 9)).toBe(100);
  });

  it('topea la penalidad por datos faltantes y no baja de 0', () => {
    const flags = ['a', 'b', 'c', 'd', 'e', 'f'];
    const worst: Evaluation = { ...evaluation, role_fit: 'none', match_location: 'low', keyword_evidence: [], missing_info_flags: flags };
    expect(computeScore(worst, 4)).toBe(0);
    expect(computeScore({ ...evaluation, missing_info_flags: flags }, 4)).toBe(77); // 82,5 − 6
  });

  it('no divide por cero si no hay keywords objetivo', () => {
    expect(computeScore({ ...evaluation, keyword_evidence: [] }, 0)).toBe(68);
  });
});

describe('computeTier', () => {
  it('descarta si el puesto no coincide, tenga el puntaje que tenga', () => {
    expect(computeTier({ ...evaluation, role_fit: 'none' }, 90)).toBe('discard');
  });

  it('separa fuerte de posible en 65', () => {
    expect(computeTier(evaluation, 65)).toBe('strong');
    expect(computeTier(evaluation, 64)).toBe('possible');
    expect(computeTier({ ...evaluation, role_fit: 'adjacent' }, 70)).toBe('strong');
  });
});

describe('verifyEvaluation', () => {
  const verify = (patch: Partial<Evaluation>) => verifyEvaluation({ ...evaluation, ...patch }, candidate, TARGETS);

  it('acepta una keyword dicha con otras palabras si la evidencia está literal en el texto', () => {
    const out = verify({
      keyword_evidence: [{ keyword: 'Perforación Direccional', evidence: 'diseño direccional de pozos' }],
    });
    expect(out.keyword_evidence).toEqual([
      { keyword: 'perforación direccional', evidence: 'diseño direccional de pozos' },
    ]);
  });

  it('descarta keywords con evidencia inventada, fuera de las pedidas, repetidas o con evidencia vacía', () => {
    const out = verify({
      keyword_evidence: [
        { keyword: 'offshore', evidence: 'plataformas marinas' }, // no está en el texto
        { keyword: 'HPHT', evidence: 'Certificación IWCF' }, // no es una keyword pedida
        { keyword: 'IWCF', evidence: 'certificación iwcf' },
        { keyword: 'iwcf', evidence: 'IWCF' }, // repetida
        { keyword: 'control de pozos', evidence: 'de' }, // evidencia demasiado corta
      ],
    });
    expect(out.keyword_evidence).toEqual([{ keyword: 'IWCF', evidence: 'certificación iwcf' }]);
  });

  it('baja el puesto a "none" y borra el borrador si la evidencia del puesto no está en el texto', () => {
    const out = verify({ role_evidence: 'Gerente de Perforación' });
    expect(out.role_fit).toBe('none');
    expect(out.role_evidence).toBe('');
    expect(out.outreach_draft).toBe('');
  });

  it('conserva puesto y borrador si la evidencia está, sin importar tildes ni mayúsculas', () => {
    const out = verify({ role_fit: 'adjacent', role_evidence: 'INGENIERA DE PERFORACION' });
    expect(out.role_fit).toBe('adjacent');
    expect(out.outreach_draft).toBe('Hola Mariana');
  });

  it('una ubicación de un trabajo terminado no pasa de "medium"', () => {
    expect(verify({ location_is_current: false }).match_location).toBe('medium');
    expect(verify({ location_is_current: true }).match_location).toBe('high');
    expect(verify({ match_location: 'low', location_is_current: false }).match_location).toBe('low');
  });
});
