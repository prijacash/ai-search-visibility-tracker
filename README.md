# AI Search Visibility Tracker

Track whether AI answer engines mention a local business when someone asks the kind of question that used to go to Google.

People increasingly ask ChatGPT, Gemini, and Perplexity for "best massage near me" instead of scanning a map pack. If your business is missing from those answers, you are invisible at the moment of choice. This tracker asks a fixed list of buyer questions, then records, for every answer:

- whether the business was mentioned
- where it sat in the list
- which URLs were cited
- which other businesses were named

Runs are saved with a date, so mention rate, competitors, and gaps become a trend instead of a one-off anecdote.

The sample business is **Cedar & Tide Massage**, a fictional massage studio in Westminster, CA. It is not a real client. Competitor names in the demo are fictional too, and their sites use the reserved `.example` domain.

![Dashboard placeholder. Replace with a screenshot after your first run.](docs/screenshots/dashboard-placeholder.svg)

## Demo mode

Demo mode is the default. If `GEMINI_API_KEY`, `OPENAI_API_KEY`, `PERPLEXITY_API_KEY`, and `ANTHROPIC_API_KEY` are all unset, the app does not call any model. The dashboard reads eight weeks of fictional history from `data/runs/sample-*.json`, and the page labels that data as demo.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You should see a demo banner, a rising mention-rate chart, a competitor leaderboard, a per-engine breakdown, and four questions the studio never wins.

Record another fictional snapshot (still no API calls):

```bash
npm run check
```

That writes a gitignored JSON file under `data/runs/`. Refresh the dashboard to see the new week. Sample files named `sample-*.json` stay in git; everything else in that folder does not.

## Setup for live checks

1. Copy the env template and fill in only the keys you have.

   ```bash
   cp .env.example .env.local
   ```

2. Put the business and the buyer questions in [`config/business.json`](config/business.json). Keep the questions phrased the way a customer would ask them, including the city. Do not put the business name in the question. Naming it would coach the model to mention you and inflate the score.

3. Run a check from your machine:

   ```bash
   npm run check
   ```

   Only engines whose keys are set are called. Gemini is the one with Google Search grounding. The others are thin adapters and stay off until their keys exist.

4. Start the dashboard with `npm run dev`. Once a run with `"mode": "live"` is on disk, the fictional history is hidden so it does not skew the trend.

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | For live Gemini checks | Google AI Studio key. Empty keeps demo mode. |
| `GEMINI_MODEL` | No | Defaults to `gemini-3.5-flash-lite`. |
| `OPENAI_API_KEY` | No | Turns on the OpenAI adapter. |
| `OPENAI_MODEL` | No | Defaults to `gpt-5.4-mini`. |
| `PERPLEXITY_API_KEY` | No | Turns on the Perplexity adapter (`sonar` by default). |
| `ANTHROPIC_API_KEY` | No | Turns on the Anthropic adapter. |
| `ANTHROPIC_MODEL` | No | Defaults to `claude-haiku-4-5`. |
| `CRON_SECRET` | For `/api/cron` | Long random string. Vercel sends it as `Authorization: Bearer …`. |
| `CHECK_DELAY_MS` | No | Pause between live calls. Default `300`. Demo runs do not wait. |

Never commit real keys. `.env.local` is gitignored.

### Weekly cron

[`vercel.json`](vercel.json) schedules `GET /api/cron` for Mondays at 15:00 UTC. The route refuses every request unless `CRON_SECRET` matches.

Vercel’s filesystem is read-only, so the cron can compute a run and then fail to save it. The response says so. Persistent cron storage needs a `RunStore` backed by Supabase or Vercel Blob. Until that exists, `npm run check` on a writable machine is the path that actually keeps history. Short function limits can also time out a full grounded run of 20 questions; the CLI does not have that limit.

Try the route locally:

```bash
CRON_SECRET=dev-secret npm run dev
curl -H "Authorization: Bearer dev-secret" http://localhost:3000/api/cron
```

## How a run is scored

Each adapter returns prose, a structured list of businesses, and any citation URLs. Mention detection then:

- matches the business name and aliases case-insensitively, treating `&` and `and` as the same
- matches the website host in the answer or in cited URLs, including a `www` prefix
- allows a one-character typo on the distinctive words, but only when those words still sit next to each other

Competitors are the other names in the model’s list, or in a numbered list when the model forgets the JSON. The tracked business is removed from that leaderboard.

The prompts do not include your business name. The question text is the whole user message.

## Adding a business

Edit `config/business.json`:

```json
{
  "business": {
    "name": "Your studio name",
    "city": "Westminster",
    "region": "CA",
    "category": "massage studio",
    "website": "https://example.com",
    "aliases": ["Short name"]
  },
  "questions": [
    { "id": "best-massage", "text": "best massage near Westminster CA" }
  ]
}
```

About twenty specific buyer questions is enough for a weekly read. Use stable `id`s so invisible-question history survives a wording tweak.

Regenerate the fictional history after you change the sample (not needed for a real business you will check live):

```bash
npm run generate:samples
```

## Project layout

- `config/business.json` — business profile and questions
- `src/lib/engines` — adapter interface, Gemini, and the OpenAI / Perplexity / Anthropic stubs
- `src/lib/mention.ts` — name, alias, domain, and fuzzy matching
- `src/lib/storage` — `RunStore`. v1 writes `data/runs/<timestamp>.json`
- `src/lib/runner.ts` — shared by `npm run check` and `/api/cron`
- `src/app/page.tsx` — the dashboard
- `data/runs/sample-*.json` — eight weeks of fictional history

## Cost

Demo mode is free and makes no API calls.

Gemini is the intended live engine. The default model is `gemini-3.5-flash-lite` on the Gemini Developer API, which has a free tier. Google Search grounding is requested on every Gemini call. On current Gemini 3 models that grounding includes a monthly pool of free search queries and is billed per query after that. A weekly batch of about twenty questions stays small, but free-tier projects are sometimes blocked from grounding. When the API rejects the search tool, this app retries once without it and marks the answer as not grounded. Confirm the live quota in Google AI Studio before you leave a cron running.

OpenAI, Perplexity, and Anthropic are pay-as-you-go. They are off until you set a key. A twenty-question week is usually cents to a few dollars, depending on the model. Override the model env vars if a default id has been retired. Prices move; check the vendor’s pricing page.

If you publish grounded Gemini answers, follow Google’s grounding attribution rules. This v1 lists citation URLs and does not embed Google’s search-suggestion HTML.

## Tests and build

```bash
npm test
npm run build
```

Tests cover mention detection, run aggregation, the demo history, cron auth, and a keyless runner pass.

## Roadmap

- `RunStore` implementation on Supabase or Vercel Blob, so the Monday cron keeps history
- auth in front of the dashboard
- an alert when mention rate drops or a question goes invisible
- per-question trend lines and CSV export
- a review step for fuzzy matches
- richer adapters (native citations for OpenAI and Anthropic, not only Gemini grounding and Perplexity’s citation array)

## What v1 does not do

It does not deploy itself, and it does not merge its own pull request. It does not log into a real client account. It does not persist cron output on Vercel. It does not try to influence the models; it only records what they already say.
