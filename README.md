# Sourcing Copilot

Copiloto de sourcing para recruiters: de una vacante (y hasta 3 perfiles ideales) a una bandeja de candidatos de LinkedIn puntuados, con un borrador de mensaje para cada uno. **No scrapea LinkedIn ni envía mensajes**: busca en Google por la API de Serper.dev y el recruiter contacta a mano.

Estado: **backend core** (sin API ni interfaz todavía). Los tests corren con mocks. El recorrido se probó una vez con resultados reales de Google cargados a mano (`scripts/manual-run.ts`); los clientes de Serper y del LLM todavía no se llamaron contra los servicios reales.

## Correr

```
npm install
npm test          # tests, sin red
npm run demo      # el pipeline entero con mocks, impreso en consola
```

Con `USE_MOCKS=1` (o sin `.env`) no se gasta ningún crédito. Para usar Serper y el LLM reales: copiar `.env.example` a `.env`, cargar las claves y poner `USE_MOCKS=0`.

## Estructura

```
db/migrations/0001_init.sql   Esquema Postgres (schema `sourcing`, pgvector habilitado). Sin aplicar.
scripts/demo.ts               Corrida de punta a punta por consola.
scripts/manual-run.ts         Resultados y evaluaciones cargados a mano → bandeja en HTML (carpeta `runs/`, fuera de git).
src/
  config.ts                   Variables de entorno y elección mock / real.
  domain/types.ts             Tipos del dominio (vacante, ADN, plan, candidato, evaluación).
  linkedin/normalize.ts       URL de perfil → slug único; parseo del título de Google.
  search/                     SearchProvider + cliente Serper + mock con fixtures.
  llm/                        LlmClient (API compatible con OpenAI) + mock + validadores.
  prompts/                    dna · queries · scoring: prompt, JSON Schema estricto y parser.
  pipeline/
    queries.ts                Matriz de queries X-Ray (en código, no en el LLM).
    dedup.ts                  Un candidato por slug.
    score.ts                  Fórmula del puntaje 0–100 y verificación de la rúbrica.
    run.ts                    Orquesta los pasos A → D.
  enrichment/provider.ts      Interfaz EnrichmentProvider (Fase 3). Hoy sin proveedor.
tests/
```

Lo que falta para la Fase 1 se suma sin mover nada de lo anterior: `src/storage/` (persistencia en Postgres), `app/` (Next.js: rutas de API y bandeja).

## Decisiones

- **TypeScript en todo.** El dashboard va en Next.js; un solo lenguaje y los tipos del dominio se comparten con la interfaz.
- **Sin dependencias de runtime.** Serper y el LLM se llaman con `fetch`. Solo hay dependencias de desarrollo (TypeScript, Vitest, tsx).
- **El LLM no escribe las queries.** Devuelve bloques (títulos, empresas, términos, alias de ubicación) y el código arma la matriz. Así la doble pasada de dominio, el bloque `OR` de ubicación, la exclusión de seeds y el tope de 20 se cumplen siempre y se pueden testear.
- **El puntaje se calcula en código** (`pipeline/score.ts`, pesos en `WEIGHTS`). El puesto va en tres niveles (`exact` 40, `adjacent` 25, `none` 0). Además se verifica lo comprobable: el LLM tiene que citar el fragmento que respalda el puesto y cada keyword, y si ese fragmento no está literal en el titular o el snippet, no cuenta. Así una keyword dicha con otras palabras suma ("Diseño Direccional" para "perforación direccional") sin que el modelo pueda inventarla. Una ubicación que sale de un trabajo terminado no pasa de `medium`, y no hay borrador si el puesto no coincide.
- **La bandeja se parte en tres pilas** (`computeTier`): `discard` si el puesto no coincide; si no, `strong` desde 65 puntos y `possible` por debajo. El número solo ordena dentro de la pila. El corte de 65 es un valor inicial, sin validar con una headhunter.
- **Fallas parciales no tiran la corrida.** Una query o una evaluación que falla queda en `failures` y el resto sigue.
- **Costo por búsqueda:** hasta 20 créditos de Serper (1 por query de 10 resultados) + 1 por cada seed pasado como URL, y 1 llamada de LLM por candidato único + 2.

## Límites conocidos

- Con solo el snippet de Google, casi nunca se ven años de experiencia ni seniority: el puntaje máximo sin enriquecimiento es 95 y los faltantes quedan en `missing_info_flags`.
- Un seed pasado como URL depende de que Google tenga indexado ese perfil. Si no aparece, queda avisado en `failures`: pegar el texto del perfil.
- El borrador de mensaje se limita por prompt a datos del snippet; en código solo se verifica que no exista cuando el puesto no coincide. Hay que leerlo antes de enviar.

## Datos personales

Los resultados de búsqueda son datos de personas reales. La carpeta `runs/` está en `.gitignore`: no se commitean. Los fixtures de `src/search/fixtures/` son inventados.

## Licencia

MIT. Ver `LICENSE`.
