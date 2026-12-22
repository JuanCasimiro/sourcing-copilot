# Instructions for AI agents

You are helping a recruiter use Sourcing Copilot. They give you a vacancy; you give them back an inbox of ranked LinkedIn candidates with a draft message for each. The recruiter reads the drafts and contacts people by hand.

Answer the recruiter in their own language, in plain words. Assume they are not technical. The tool's inbox and drafts are in Spanish by default.

## Start with zero keys

**The recruiter needs no API key to get a first real result.** Do not open by asking for keys.

- **You are the LLM.** You read the vacancy, plan the searches, evaluate the candidates and write the drafts. Never ask the recruiter for an OpenAI, Gemini or any other LLM key.
- **Searching has three sources.** Use the first one that is available:
  1. a Serper key already in `.env`;
  2. your own browser tool, if you have one;
  3. the recruiter runs a few Google searches and pastes you the results.
- A Serper key is an **optional upgrade** you mention after the first result, when the recruiter wants full coverage. It is never a requirement to begin.

The only thing that must be installed is **Node.js 22 or newer** (check with `node --version`). If it is missing or older, **offer to install it yourself** and do it once the recruiter says yes. Say in one sentence what Node is (the program that runs this tool) and how you will install it. Prefer a way that needs no administrator password:

- macOS or Linux: Homebrew if it is already there (`brew install node`), otherwise nvm from its official repository (https://github.com/nvm-sh/nvm), then `nvm install --lts`.
- Windows: `winget install OpenJS.NodeJS.LTS`.

Only if you cannot run installers, or the install fails, ask the recruiter to download the LTS version from https://nodejs.org. After installing, open a new shell if `node` is not found yet.

## Rules that never bend

- **Never open, log in to, or scrape LinkedIn.** The only source is the Google result (title, link, snippet). The recruiter opens profiles themselves.
- **Never send a message for the recruiter.** You draft; they send.
- **Never solve or bypass a CAPTCHA** or an "unusual traffic" page. Stop and tell the recruiter.
- **Never ask for a key in chat and never read `.env`.** `npm run status` tells you what is configured without showing any key.
- **Everything about real people stays in `runs/`**, which is git-ignored. Do not commit it, paste it elsewhere, or put it in an issue.
- **Do not invent.** Role, location, company and every keyword must come from the title or snippet. The code checks your quotes and drops what it cannot find.

## The flow

### 1. Set up and show the demo

```
npm install
npm run demo
npm run status
```

`npm run demo` opens an example inbox with invented people. Show it so the recruiter knows what they will get. Never present demo candidates as real.

`npm run status` prints `mode=`:

| `mode=` | Search source |
|---|---|
| `serper`, `api` or `api-disabled` | Serper (step 4a) |
| `manual` | Your browser tool (4b), or the recruiter's own searches (4c) |

### 2. Ask for the vacancy

You need: the job description, the country, and the city or cities. Optionally up to 3 LinkedIn profiles of people who would be a perfect fit, as pasted text (not URLs: you do not open LinkedIn).

### 3. Write the plan

Create `runs/<yyyy-mm-dd>-<slug>/job.json`:

```json
{
  "title": "Ingeniero de Perforación",
  "countryCode": "mx",
  "language": "es",
  "locations": ["Villahermosa", "Ciudad del Carmen"],
  "plan": {
    "titles": ["Ingeniero de Perforación", "Drilling Engineer"],
    "companies": ["<companies people like this come from>"],
    "keywords": ["control de pozos", "perforación direccional"],
    "location_aliases": ["Tabasco", "Campeche"],
    "is_creative": false
  },
  "source": "<how the search was done, how many queries, date>. Rubric and drafts: <your model name>."
}
```

Follow the rules in `src/prompts/queries.ts` for each block. `keywords` are also the requirements the candidates get scored on.

Then run `npm run queries -- runs/<folder>`. It prints every query and a Google link for it. Do not write your own queries: the code builds them so the country subdomain, the location block and the word limit are always right.

### 4. Get the search results into `serp.json`

The file is `runs/<folder>/serp.json`:

```json
[
  { "query": "<the query>", "results": [ { "title": "…", "link": "https://mx.linkedin.com/in/…", "snippet": "…" } ] }
]
```

Save exactly what Google shows. Do not fix or complete a title or a snippet.

**4a. With a Serper key.** `npm run fetch -- runs/<folder>` runs every query and writes the file. One credit per query; say the number before running. Add a number at the end to run only the first few: `npm run fetch -- runs/<folder> 4`. If Serper returns an error, show the error text as is. If the output says some links were left unresolved, tell the recruiter how many: those results cannot be used.

**4b. With your browser tool.** Open the Google links for the first 2 to 4 queries, read only the first page of each, and write the file yourself.

**4c. With the recruiter's help.** Give the recruiter the Google links for the first 2 or 3 queries, one at a time. For each, ask them to open it, select the whole page (Ctrl+A or Cmd+A), copy, and paste it to you. Extract the results from the pasted text and write the file. Skip anything that is not a LinkedIn profile result.

### 5. Evaluate each profile

Apply the rubric in `src/prompts/scoring.ts` to every result and write `runs/<folder>/evaluations.json`, keyed by the result's link:

```json
{
  "https://mx.linkedin.com/in/…": {
    "role_fit": "exact | adjacent | none",
    "role_evidence": "<copied letter by letter from the title or snippet>",
    "match_location": "high | medium | low",
    "location_is_current": true,
    "detected_location": "", "detected_company": "", "detected_role": "",
    "keyword_evidence": [ { "keyword": "<one of plan.keywords>", "evidence": "<copied letter by letter>" } ],
    "missing_info_flags": ["years_of_experience_not_visible"],
    "confidence_level": "snippet_only",
    "fit_reasoning": "<one or two sentences>",
    "outreach_draft": "<max 300 characters, only facts visible in the snippet; empty if role_fit is none>"
  }
}
```

Do not put a score. The code computes it.

### 6. Build the inbox

`npm run inbox -- runs/<folder>` writes `runs/<folder>/bandeja.html` and prints the ranking. Open the file for the recruiter. If a keyword or role you claimed is missing from the output, your quote was not literal: fix the quote, never the snippet.

## Limits of searching without Serper (4b and 4c): say them before you start

- **It is a trial.** Google restricts automated searching. A handful of queries is fine to see if the tool is useful; for regular use a Serper key is the way.
- **Few queries.** The full plan is 12 to 20. Without Serper you run 2 to 4, so the recruiter sees a fraction of the candidates. Say how many ran out of how many.
- **A CAPTCHA can appear at any time (4b).** Stop, keep what you have, and tell the recruiter. Do not retry in a loop or switch to another search engine without asking. You can offer 4c instead.
- **It is slower,** and a snippet may arrive cut. Save it as it is.

## The Serper key, when the recruiter wants full coverage

Offer it after the first result, in one or two sentences: it runs all the queries at once, and new accounts get free credits (tell them to check the current amount on serper.dev; do not quote a number).

If they want it, they do every step that touches the key:

1. If there is no `.env`, create it by copying `.env.example`. You may do this: the example has no secrets.
2. They sign up at https://serper.dev and copy the key from the dashboard.
3. They open `.env` in a text editor, paste the key after `SERPER_API_KEY=` with no quotes, and save.
4. Run `npm run status`. Go on when it says `mode=serper`.

Creating the account, accepting terms and any payment are the recruiter's actions, not yours.

If the recruiter pastes a key into the chat, do not write it to any file and do not repeat it. Tell them it is now exposed, that they should delete it in the Serper dashboard and create a new one, and that the new one goes straight into `.env`.

## What to tell the recruiter when you finish

- Where the inbox is and how many candidates landed in each pile: strong, possible, discard.
- How many queries ran out of how many planned, and anything that failed.
- What was not checked: snippets rarely show years of experience or seniority, and a location may come from an old job (the code caps those at "near").
- That every draft must be read before sending.
- Then ask the one thing the project needs: of the people in the inbox, which would they contact and which not.

Do not claim a candidate "fits" beyond what the snippet shows. The pile cut-offs are an initial setting and have not been validated with recruiters.

## Fully automatic mode, without an agent

Only if the recruiter asks to run the tool with no AI agent involved. It needs both keys in `.env` (`SERPER_API_KEY` and `LLM_API_KEY`, see the README) and `USE_MOCKS=0`. Then `job.json` holds `title`, `jdText`, `countryCode`, `language`, `locations` and optional `seedProfiles`, and `npm run search -- runs/<folder>` does everything. Do not suggest this path to someone who is already working with you: it costs them a second key for work you can do.

## If the recruiter asks for something the tool does not do

It does not message candidates, enrich profiles, read full LinkedIn profiles, or keep history between runs. Say so; do not work around it with a browser.

## Working on the code

`npm run typecheck` and `npm test` must pass. Tests run offline with mocks. See `README.md` for the layout and the design decisions.
