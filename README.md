# Sourcing Copilot

[![CI](https://github.com/JuanCasimiro/sourcing-copilot/actions/workflows/ci.yml/badge.svg)](https://github.com/JuanCasimiro/sourcing-copilot/actions/workflows/ci.yml)

From a job description to a ranked inbox of LinkedIn candidates, each with a draft first message. The recruiter reads, edits and sends by hand.

**It does not scrape LinkedIn, log in to it, or send anything.** Candidates come from Google search results (X-Ray queries through the Serper.dev API). The only data used is what Google shows: title, link and snippet.

![The inbox: candidates in three piles, with the quoted evidence behind each requirement](docs/bandeja.png)

*The demo inbox. People and companies are invented. The interface and the prompts are in Spanish because the tool is built for recruiters in Latin America.*

## Try it in one minute

```
npm install
npm run demo
```

No keys, no network, no cost. It runs the whole pipeline on invented data and opens the inbox in your browser.

## The problem

A recruiter filling a niche role spends hours writing boolean searches, opening profiles one by one, and writing the same first message with small changes. An LLM can do most of that, but two things go wrong when you let it:

1. **It makes things up.** Ask a model whether a candidate "has offshore experience" from a two-line snippet and it will often say yes.
2. **Its output is not repeatable.** Ask it for search queries or a 0–100 score and you get something different every run, with rules silently dropped.

## How this handles it

**The model proposes, the code decides.** The LLM is used for judgement on text. Everything that has rules is done in code and tested.

| Step | The LLM does | The code does |
|---|---|---|
| Queries | Returns blocks: job titles, companies, keywords, location aliases | Builds the query matrix: country subdomain and global domain, location block, seed exclusion, cap of 20 |
| Evaluation | Fills a rubric per candidate, under a strict JSON schema | Checks every quote against the snippet and drops what is not there |
| Score | Nothing | Computes 0–100 from the rubric with fixed weights |
| Piles | Nothing | Strong, possible, discard |

### Claims need a quote

For the role and for each requirement, the model must return the exact fragment of the snippet that supports it. The code keeps a claim only if that fragment is literally in the text (ignoring case and accents).

Take this invented result:

> **Ernesto Camacho Lira - Drilling Supervisor - Servicios Petroleros Usumacinta**
> Ciudad del Carmen, Campeche · Drilling Supervisor · Servicios Petroleros Usumacinta. Operaciones offshore, perforación direccional, IADC WellSharp.

| Model claims | Quote it gives | Result |
|---|---|---|
| offshore | "Operaciones offshore" | Kept |
| control de pozos (well control) | "IADC WellSharp" | Kept: said in other words, but the quote is in the text |
| IWCF | "IWCF nivel 4" | Dropped: that quote is not in the snippet |
| HPHT | "Operaciones offshore" | Dropped: not one of the requested keywords |

So a requirement stated in other words or in another language still counts, and one the model imagined does not. The same check applies to the job title: no literal quote, no role match, and no draft message.

The score for that candidate is then plain arithmetic: neighbouring role 25 + requested location 25 + 3 of 5 requirements 15 + snippet-only confidence 5 − one missing data point 2 = **68**.

What the check does not do: it proves the quote exists, not that it really supports the requirement. That judgement is the model's, and the recruiter sees the quote next to each chip to overrule it.

### Other decisions

- **Three role levels.** Exact (40), neighbouring (25), none (0). A drilling supervisor is worth showing for a drilling engineer role, but below the engineers.
- **A location from a past job is capped.** Snippets often show the city of a job that ended years ago.
- **No role match, no draft,** and the score is capped so it never ranks above a match.
- **Partial failures do not stop a run.** A failed query or evaluation is reported and the rest continues.
- **No runtime dependencies.** Serper and the LLM are called with `fetch`. Any OpenAI-compatible endpoint works.
- **Mocks by default.** Without `USE_MOCKS=0` nothing is spent.

## Use it on a real vacancy

```
npm run status    # shows which mode is available, never prints a key
```

**With API keys.** Set them up as described below, put the vacancy in `runs/<folder>/job.json` and run `npm run search -- runs/<folder>`. Cost per vacancy: up to 20 Serper credits and one LLM call per unique candidate plus two.

**Without a Serper key, with an AI agent.** An agent that has a browser tool (Claude Code, for example) can run a few of the queries in Google itself, act as the LLM, and build the same inbox. [`AGENTS.md`](AGENTS.md) tells the agent how, and what the limits are: a handful of queries, a CAPTCHA can stop it, and it is a way to try the tool, not to work with it daily.

### API keys

Two keys, both go in a file called `.env` on your own machine. They are never committed and nothing in this repository sends them anywhere except to the service they belong to.

| Key | What it pays for | Where to get it |
|---|---|---|
| `SERPER_API_KEY` | The Google searches: 1 credit per query, up to 20 per vacancy | [serper.dev](https://serper.dev): sign up, then copy the key from the dashboard. New accounts get free credits; check the current amount there |
| `LLM_API_KEY` | Reading the vacancy and evaluating each candidate | Any OpenAI-compatible provider. [OpenAI](https://platform.openai.com/api-keys) or [Google AI Studio](https://aistudio.google.com/apikey) (Gemini) both work |

1. Copy `.env.example` to `.env`.
2. Paste each key after its `=` sign, with no quotes or spaces.
3. For Gemini, also change `LLM_BASE_URL` and `LLM_MODEL` to the values shown in the comment inside `.env.example`.
4. Change `USE_MOCKS=1` to `USE_MOCKS=0`. While it is `1`, the tool uses invented data and spends nothing, even with keys set.
5. Run `npm run status`. It should say `mode=api`.

A key is a password that spends money. Do not paste it in a chat, an email or a screenshot. If one leaks, delete it in the provider's dashboard and create a new one.

## Status

Honest version:

- The core pipeline, the scoring and the inbox are built and covered by an offline test suite.
- It was run once on real Google results for one vacancy, searched by hand: 18 profiles from 2 queries. The author judged 16 of them relevant. No recruiter has validated the ranking yet.
- The Serper and LLM clients are written but have **not** been called against the real services yet.
- The score weights and the pile cut-off are initial values.

Next: a small local web interface and storage in SQLite, so a recruiter can use it without a terminal. `db/migrations/0001_init.sql` is a draft Postgres schema for a later multi-user version; nothing uses it today.

## Layout

```
AGENTS.md                     Instructions for an AI agent operating the tool.
scripts/
  demo.ts                     Whole pipeline on invented data → out/bandeja.html
  status.ts                   Which mode the current configuration allows.
  run.ts                      A real vacancy with the configured providers.
  queries.ts · manual-run.ts  Manual mode: print the queries, build the inbox from saved results.
src/
  domain/types.ts             Vacancy, plan, candidate, evaluation.
  linkedin/normalize.ts       Profile URL → unique slug.
  search/                     SearchProvider, Serper client, mock with fixtures.
  llm/                        OpenAI-compatible client, mock, output validators.
  prompts/                    Prompt, strict JSON schema and parser for each LLM step.
  pipeline/                   queries · dedup · score · run
  report/inbox.ts             The inbox as one self-contained HTML file.
  enrichment/provider.ts      Interface for a future profile-enrichment provider.
tests/
```

## Limits

- Snippets rarely show years of experience or seniority. Those are listed as "not visible" on each card.
- Draft messages are limited by prompt to facts in the snippet. Code only guarantees there is no draft when the role does not match. Read every draft before sending.
- A seed profile given as a URL only works if Google has it indexed. Otherwise paste the profile text.

## Personal data

Search results are data about real people. Runs are written to `runs/`, which is git-ignored. Everything in this repository (fixtures, demo, screenshot) is invented.

## License

MIT. See `LICENSE`.
