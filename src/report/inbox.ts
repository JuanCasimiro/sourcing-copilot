import type { ScoredCandidate, Tier } from '../domain/types';
import { TIERS } from '../pipeline/score';
import { fold } from '../text';

export interface InboxInput {
  title: string;
  locations: string[];
  /** Ya ordenados por puntaje. */
  results: ScoredCandidate[];
  searches: number;
  rawResults: number;
  /** Línea libre bajo el título (de dónde salen los datos). */
  note?: string;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const LOCATION_LABEL = { high: 'Ubicación: coincide', medium: 'Ubicación: cerca', low: 'Ubicación: no coincide' };

const ROLE_LABEL = { exact: 'Puesto: el de la vacante', adjacent: 'Puesto: vecino', none: 'Puesto: no coincide' };
const TIER_INFO: Record<Tier, { title: string; hint: string }> = {
  strong: { title: 'Fuertes', hint: 'Puesto y zona a la vista. Empezá por acá.' },
  possible: { title: 'Posibles', hint: 'Puesto vecino, o falta ver la zona. Conviene abrir el perfil antes de escribir.' },
  discard: { title: 'Para descartar', hint: 'El puesto que se ve no coincide. Sin mensaje.' },
};

const sameText = (a: string, b: string) => fold(a) === fold(b);
const FLAG_LABEL: Record<string, string> = {
  years_of_experience_not_visible: 'años de experiencia',
  location_not_visible: 'ubicación actual',
  current_company_not_visible: 'empresa actual',
  seniority_not_visible: 'seniority',
  skills_not_visible: 'habilidades',
  language_not_visible: 'idiomas',
};

/** Bandeja en un HTML autocontenido: tres pilas, borrador copiable y estado guardado en el navegador. */
export function renderInboxHtml(input: InboxInput): string {
  const { results } = input;
  const card = ({ candidate: c, evaluation: e, score, tier }: ScoredCandidate) => {
      const chips = [
        `<span class="chip role-${e.role_fit}">${ROLE_LABEL[e.role_fit]}</span>`,
        `<span class="chip loc-${e.match_location}">${LOCATION_LABEL[e.match_location]}</span>`,
        `<span class="chip">${e.confidence_level === 'full_data' ? 'Perfil completo' : 'Solo snippet'}</span>`,
        ...e.keyword_evidence.map((k) => `<span class="chip kw">${esc(k.keyword)}${sameText(k.keyword, k.evidence) ? '' : ` <q>${esc(k.evidence)}</q>`}</span>`),
      ].join('');
      const meta = [e.detected_role, e.detected_company, e.detected_location].filter(Boolean).map(esc).join(' · ');
      return `<article class="card" data-slug="${esc(c.linkedinSlug)}">
    <div class="score ${tier}" title="Puntaje de orden dentro de la pila">${score}</div>
    <div class="body">
      <h3>${esc(c.fullName)}</h3>
      <p class="headline">${esc(c.headline)}</p>
      <p class="meta">${meta}</p>
      <div class="chips">${chips}</div>
      <p class="why">${esc(e.fit_reasoning)}</p>
      ${e.missing_info_flags.length ? `<p class="missing">No se ve: ${e.missing_info_flags.map((f) => esc(FLAG_LABEL[f] ?? f)).join(', ')}</p>` : ''}
      ${e.outreach_draft ? `<textarea rows="4">${esc(e.outreach_draft)}</textarea>` : '<p class="nodraft">Sin borrador: el puesto no coincide.</p>'}
      <div class="actions">
        ${e.outreach_draft ? '<button class="copy">Copiar mensaje</button>' : ''}
        <a class="btn" href="${esc(c.linkedinUrl)}" target="_blank" rel="noopener noreferrer">Abrir LinkedIn</a>
        <select class="status" aria-label="Estado">
          <option value="pending">Pendiente</option>
          <option value="contacted">Contactado</option>
          <option value="too_junior">Descartado: muy junior</option>
          <option value="other_industry">Descartado: otra industria</option>
          <option value="wrong_location">Descartado: ubicación incorrecta</option>
          <option value="not_relevant">Descartado: no relevante</option>
        </select>
      </div>
    </div>
  </article>`;
  };

  const sections = (['strong', 'possible', 'discard'] as const)
    .map((tier) => {
      const group = results.filter((r) => r.tier === tier);
      if (!group.length) return '';
      return `<section class="tier">
  <h2 class="tier-title ${tier}">${TIER_INFO[tier].title} <span>${group.length}</span></h2>
  <p class="tier-hint">${TIER_INFO[tier].hint}</p>
  ${group.map(card).join('\n')}
  </section>`;
    })
    .join('\n');

  return `<!doctype html>
  <html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Bandeja — ${esc(input.title)}</title>
  <style>
    :root{--bg:#f4f5f7;--card:#fff;--ink:#15181d;--mut:#5b6472;--line:#dfe3e8;--acc:#0a66c2}
    *{box-sizing:border-box} body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,Segoe UI,sans-serif}
    header{max-width:820px;margin:0 auto;padding:28px 16px 8px} h1{margin:0 0 4px;font-size:22px}
    header p{margin:2px 0;color:var(--mut);font-size:13px}
    main{max-width:820px;margin:0 auto;padding:8px 16px 48px;display:grid;gap:12px}
    .card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px;display:grid;grid-template-columns:56px 1fr;gap:14px}
    .card.done{opacity:.55}
    .score{width:56px;height:56px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:19px;color:#fff}
    .score.strong{background:#17803d}.score.possible{background:#b26a00}.score.discard{background:#8a94a3}
    .tier{display:grid;gap:12px;margin-top:14px}
    .tier-title{margin:0;font-size:18px;padding-left:10px;border-left:5px solid}
    .tier-title span{font-weight:400;color:var(--mut)}
    .tier-title.strong{border-color:#17803d}.tier-title.possible{border-color:#b26a00}.tier-title.discard{border-color:#8a94a3}
    .tier-hint{margin:-6px 0 0;color:var(--mut);font-size:13px}
    .chip.role-exact{background:#dff3e6;color:#12602e}.chip.role-adjacent{background:#fdefd3;color:#7a4a00}
    h3{margin:0;font-size:17px}.headline{margin:2px 0 0}.meta{margin:2px 0 0;color:var(--mut);font-size:13px}
    .chips{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
    .chip{font-size:12px;padding:2px 8px;border-radius:99px;background:#eef0f3;color:#3a4350}
    .loc-high{background:#dff3e6;color:#12602e}.loc-medium{background:#fdefd3;color:#7a4a00}.kw{background:#e3eefb;color:#0b4f96}.kw q{color:#4a6f99;font-style:italic}
    .why{margin:0 0 6px}.missing,.nodraft{margin:0 0 8px;color:var(--mut);font-size:13px}
    textarea{width:100%;font:inherit;padding:10px;border:1px solid var(--line);border-radius:8px;resize:vertical}
    .actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;align-items:center}
    button,.btn,select{font:inherit;font-size:14px;padding:8px 14px;border-radius:8px;border:1px solid var(--line);background:#fff;color:var(--ink);cursor:pointer;text-decoration:none}
    button.copy{background:var(--acc);border-color:var(--acc);color:#fff;font-weight:600}
    select{margin-left:auto}
    @media(max-width:520px){.card{grid-template-columns:1fr}select{margin-left:0}}
  </style></head><body>
  <header>
    <h1>${esc(input.title)} — ${esc(input.locations.join(', '))}</h1>
    <p>${results.length} candidatos · ${input.searches} búsquedas · ${input.rawResults} resultados</p>
    <p>El número ordena dentro de cada pila; "fuerte" arranca en ${TIERS.strongFrom}.</p>
    ${input.note ? `<p>${esc(input.note)}</p>` : ''}
    <p>Los datos salen solo del resultado de Google, no del perfil completo. Leé cada mensaje antes de enviarlo.</p>
  </header>
  <main>
  ${sections}
  </main>
  <script>
    for (const card of document.querySelectorAll('.card')) {
      const key = 'sc:' + card.dataset.slug, sel = card.querySelector('.status');
      const paint = () => card.classList.toggle('done', sel.value !== 'pending');
      sel.value = localStorage.getItem(key) || 'pending'; paint();
      sel.addEventListener('change', () => { localStorage.setItem(key, sel.value); paint(); });
      const btn = card.querySelector('.copy');
      if (btn) btn.addEventListener('click', async () => {
        await navigator.clipboard.writeText(card.querySelector('textarea').value);
        btn.textContent = 'Copiado'; setTimeout(() => (btn.textContent = 'Copiar mensaje'), 1500);
      });
    }
  </script>
  </body></html>`;
}
