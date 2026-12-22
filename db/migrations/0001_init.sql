-- Sourcing Copilot — esquema inicial (Fase 1).
-- Sin aplicar en ninguna base todavía.
-- Schema propio para poder convivir con otras apps en el mismo proyecto de Supabase.

create extension if not exists vector;   -- Fase 2 (talent pool). La columna de embedding se agrega ahí,
                                         -- cuando esté elegido el modelo: la dimensión no se cambia después.

create schema if not exists sourcing;

create table sourcing.search_jobs (
  id                      uuid primary key default gen_random_uuid(),
  title                   text not null,
  jd_text                 text not null,
  country_code            text not null check (country_code ~ '^[a-z]{2}$'),
  language                text not null check (language ~ '^[a-z]{2}$'),
  locations_json          jsonb not null default '[]',
  seed_profiles_json      jsonb not null default '[]',
  seed_dna_json           jsonb,
  query_plan_json         jsonb,
  generated_queries_json  jsonb not null default '[]',
  stats_json              jsonb,
  status                  text not null default 'pending'
                          check (status in ('pending', 'running', 'done', 'failed')),
  error                   text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

-- Un candidato existe una sola vez en toda la base, lo encuentre la búsqueda que lo encuentre.
create table sourcing.candidates (
  id                 uuid primary key default gen_random_uuid(),
  linkedin_slug      text not null unique,
  linkedin_url       text not null,
  full_name          text not null default '',
  headline           text not null default '',
  snippet            text not null default '',
  detected_location  text not null default '',
  detected_company   text not null default '',
  source             text not null default 'xray' check (source in ('xray', 'enrichment')),
  raw_data_json      jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- La evaluación es de un candidato PARA una búsqueda: el mismo perfil puede puntuar distinto en otra.
create table sourcing.search_results (
  id              uuid primary key default gen_random_uuid(),
  search_job_id   uuid not null references sourcing.search_jobs (id) on delete cascade,
  candidate_id    uuid not null references sourcing.candidates (id) on delete cascade,
  score           smallint not null check (score between 0 and 100),
  evaluation_json jsonb not null,
  outreach_draft  text not null default '',
  status          text not null default 'pending'
                  check (status in ('pending', 'contacted', 'discarded')),
  discard_reason  text check (discard_reason in
                    ('too_junior', 'other_industry', 'wrong_location', 'not_relevant')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (search_job_id, candidate_id),
  -- El motivo va si y solo si está descartado.
  check ((status = 'discarded') = (discard_reason is not null))
);

-- La bandeja: resultados de una búsqueda, por estado, de mayor a menor puntaje.
create index search_results_inbox_idx
  on sourcing.search_results (search_job_id, status, score desc);
create index search_results_candidate_idx
  on sourcing.search_results (candidate_id);

create function sourcing.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger search_jobs_touch before update on sourcing.search_jobs
  for each row execute function sourcing.touch_updated_at();
create trigger candidates_touch before update on sourcing.candidates
  for each row execute function sourcing.touch_updated_at();
create trigger search_results_touch before update on sourcing.search_results
  for each row execute function sourcing.touch_updated_at();

-- Supabase: datos de personas. RLS prendido y sin políticas = la API pública (anon / authenticated)
-- no lee ni escribe nada. El backend entra por DATABASE_URL, que no pasa por RLS.
alter table sourcing.search_jobs    enable row level security;
alter table sourcing.candidates     enable row level security;
alter table sourcing.search_results enable row level security;
revoke all on schema sourcing from public, anon, authenticated;
revoke all on all tables in schema sourcing from public, anon, authenticated;
