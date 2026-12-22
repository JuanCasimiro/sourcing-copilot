# Sourcing Copilot

[![CI](https://github.com/JuanCasimiro/sourcing-copilot/actions/workflows/ci.yml/badge.svg)](https://github.com/JuanCasimiro/sourcing-copilot/actions/workflows/ci.yml)

**What it is.** A sourcing assistant for recruiters. You give it a job description; it gives you back a ranked list of LinkedIn candidates, with the reason each one is there and a draft first message.

**What it does.**

1. Reads the vacancy and writes the Google searches a senior sourcer would write (X-Ray searches over public LinkedIn profiles).
2. Collects the results and removes duplicates.
3. Checks each candidate against the vacancy: role, location, and each requirement, quoting the text that supports it.
4. Sorts them into three piles: **strong**, **possible** and **discard**.
5. Drafts a first message for each one, using only what is visible about that person.

**How it helps the recruiter.**

- No more writing boolean searches by hand, or running them one by one.
- You start from a sorted shortlist instead of a page of search results, and you see why each person is on it.
- Every first message is already drafted. You read it, adjust it and send it yourself.
- It tells you what it could not see (years of experience, current city) instead of guessing.

**What it is not.**

- **Not a LinkedIn scraper.** It never opens, logs in to, or reads LinkedIn. It only uses what Google shows for each profile: title, link and a two-line snippet.
- **Not an auto-messenger.** It sends nothing. The recruiter contacts every candidate by hand.
- **Not a replacement for the recruiter's judgement.** It works from two lines of text per person, so it shortlists and drafts; the recruiter opens the profile and decides.
- **Not a finished product.** It is a working core you run from a terminal or through an AI agent. See [what is there today](#what-is-there-today).

![The inbox: candidates in three piles, with the quoted evidence behind each requirement](docs/bandeja.png)

*The demo inbox. People and companies are invented. The interface and the prompts are in Spanish because the tool is built for recruiters in Latin America.*

## Try it in one minute

```
npm install
npm run demo
```

No keys, no network, no cost. It runs the whole pipeline on invented data and opens the inbox in your browser.

**Requirement:** [Node.js](https://nodejs.org) 22 or newer. Nothing else: the tool has no runtime dependencies, no database and no server. The inbox is a single HTML file.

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

**The easy way: with an AI agent, no keys.** If you use an AI agent that can run commands on your computer (Claude Code, for example), tell it:

> Clone https://github.com/JuanCasimiro/sourcing-copilot, read AGENTS.md and follow it. I want to try it with a real vacancy. I have no API keys.

The agent does the reading, the evaluating and the drafting itself, so **no LLM key is needed**. For the searches it uses its own browser, or gives you a few Google links and you paste back what you see. The only thing that has to be on your computer is Node.js, and the agent offers to install it for you if it is missing. [`AGENTS.md`](AGENTS.md) has the full instructions and the limits: without a search key you run 2 to 4 searches out of 12 to 20, so you see a fraction of the candidates.

**Full coverage: add a Serper key.** One free sign-up, and the agent runs every search at once (`npm run fetch`).

**Fully automatic, without an agent.** With both keys below, `npm run search -- runs/<folder>` does everything from a `job.json`. Cost per vacancy: up to 20 Serper credits and one LLM call per unique candidate plus two.

`npm run status` shows which of these your setup allows. It never prints a key.

### API keys

Working with an AI agent you need at most the first one. Both go in a file called `.env` on your own machine. They are never committed and nothing in this repository sends them anywhere except to the service they belong to.

| Key | What it pays for | Where to get it |
|---|---|---|
| `SERPER_API_KEY` | The Google searches: 1 credit per query, up to 20 per vacancy | [serper.dev](https://serper.dev): sign up, then copy the key from the dashboard. New accounts get free credits; check the current amount there |
| `LLM_API_KEY` | Reading the vacancy and evaluating each candidate | Any OpenAI-compatible provider. [OpenAI](https://platform.openai.com/api-keys) or [Google AI Studio](https://aistudio.google.com/apikey) (Gemini) both work |

1. Copy `.env.example` to `.env`.
2. Paste each key after its `=` sign, with no quotes or spaces.
3. For Gemini, also change `LLM_BASE_URL` and `LLM_MODEL` to the values shown in the comment inside `.env.example`.
4. Change `USE_MOCKS=1` to `USE_MOCKS=0`. While it is `1`, the tool uses invented data and spends nothing, even with keys set.
5. Run `npm run status`. It should say `mode=api` with both keys, or `mode=serper` with only the Serper key.

A key is a password that spends money. Do not paste it in a chat, an email or a screenshot. If one leaks, delete it in the provider's dashboard and create a new one.

## What is there today

| Piece | State |
|---|---|
| Vacancy → X-Ray query matrix | Built and tested |
| Lookalike: up to 3 ideal profiles shape the queries | Built and tested with mocks. Not tried on real profiles yet |
| Deduplication: one candidate per LinkedIn profile | Built and tested |
| Evaluation with quoted evidence, score and three piles | Built and tested |
| Draft first message per candidate | Built. Quality depends on the model |
| Inbox as one HTML file: copy the draft, open the profile, mark contacted or discarded with a reason | Built. The marks are saved in the browser only |
| Manual mode for an AI agent with a browser | Built. Run once on a real vacancy |
| Serper client | Built and run against the real service |
| LLM client (for use without an agent) | Written. **Not yet called against a real provider** |

Two real trials so far, both on the same vacancy with 2 of its queries: one searched by hand in Google (18 profiles, 16 judged relevant by the author) and one through Serper (14 profiles, 13 with a matching or neighbouring role). In both, an AI agent did the evaluation. No recruiter has validated the ranking yet, and the score weights and pile cut-off are initial values.

## What is not there, and could be added

Roughly in the order it would make sense to build it.

**1. A local web interface.** Today you need a terminal or an AI agent. A small local page with a form for the vacancy and the inbox next to it would let a recruiter use it alone.

**2. A database.** Nothing is remembered between runs: each one writes files to a folder, and the contacted and discarded marks live in the browser. With storage (SQLite is enough for one recruiter) the tool could:

- keep every vacancy and its candidates;
- recognise a person who already appeared in another search, and whether they were contacted;
- never show again someone the recruiter discarded for that role;
- build a talent pool over time.

`db/migrations/0001_init.sql` is a draft Postgres schema for a later multi-user version. Nothing uses it today.

**3. Learning from the recruiter's decisions.** Every "contacted" and every "discarded: too junior / other industry / wrong location" is a label. With those stored, the tool could:

- tune the score weights and the pile cut-off against what recruiters actually choose, instead of the author's guess;
- show the model a few accepted and rejected profiles from the same vacancy, so the next batch is evaluated with that recruiter's taste;
- learn which queries bring the candidates that get contacted, and run those first.

This is calibration from feedback, not training a model. It needs the database first.

**4. Profile enrichment.** A Google snippet is two lines: it rarely shows years of experience, seniority, full work history or skills. A B2B data provider (People Data Labs or Coresignal, for example) can return the full profile for a candidate. The plug is already in the code (`EnrichmentProvider` in `src/enrichment/provider.ts`) and the score already distinguishes "snippet only" from "full data", but no provider is connected. It would be on demand, one candidate at a time, only for those the recruiter wants to look at closer, because each lookup costs money. It also means handling more personal data, so it needs a decision on privacy rules for the country it runs in.

**5. Searching the pool by similarity.** Once there is a stored pool, "people like this one" can be answered from it with embeddings before spending on new searches.

**Not planned:** sending messages, logging in to LinkedIn, or automating a browser on LinkedIn. The recruiter always contacts by hand.

## Layout

```
AGENTS.md                     Instructions for an AI agent operating the tool.
scripts/
  demo.ts                     Whole pipeline on invented data → out/bandeja.html
  status.ts                   Which mode the current configuration allows.
  run.ts                      A real vacancy with the configured providers.
  queries.ts                  Print the queries and their Google links.
  fetch.ts                    Run the queries with Serper only → serp.json
  manual-run.ts               Build the inbox from saved results and evaluations.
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

- Since 2026 Google wraps most result links in an opaque redirect (`google.com/goto?...`), and Serper returns them that way past the first few results. The client asks Serper's own `/resolve` endpoint for the real links; it never asks Google directly. If a link cannot be resolved, that result is not a usable profile and `npm run fetch` says how many were left out.

## Personal data

Search results are data about real people. Runs are written to `runs/`, which is git-ignored. Everything in this repository (fixtures, demo, screenshot) is invented.

## License

MIT. See `LICENSE`.
