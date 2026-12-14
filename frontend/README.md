# Porchlight frontend

The Next.js 16 app (App Router, Turbopack). It serves the Porchlight UI and, until the backend is split out, the API routes described in [../backend/README.md](../backend/README.md).

Before changing OpenUI code, read [AGENTS.md](AGENTS.md), the OpenUI guide for coding agents.

## Setup

```bash
cp .env.example .env   # fill in THESYS_API_KEY and APP_ID
npm install
npm run dev            # http://localhost:3000
```

`npm run dev` first runs `npm run generate`, which rebuilds `src/generated/spec.json` from `src/lib/library.ts`. The spec is committed because the API route imports it at build time; rerun `npm run generate` after changing the component library or prompt options.

## Structure

| Path | What it holds |
|---|---|
| `src/app/` | The page, layout, global styles and the API routes. |
| `src/components/shell/` | The Porchlight shell built from the Figma design: top bar, Home dashboard, ask bar, answer view and History sheet. |
| `src/components/care/` | The 5 screens the model can render: `TodaySchedule`, `DischargeReview`, `RefillAlert`, `CareSettings`, `VisitBrief`. |
| `src/lib/care/` | Care data: zod schemas, sample data, dose and refill logic, the browser store, and the `careContext` sent with each question. |
| `src/lib/` | OpenUI client, API client, models, tools and the component library. |
| `public/figma/` | Icons and illustrations exported from the Figma file. |
| `e2e/` | Playwright browser tests and the network stubs they use. |
| `spike/` | One-off scripts from the extraction spike. Not app code. |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server. |
| `npm run build` / `npm start` | Production build and server. |
| `npm test` | Unit tests with `node --test`. |
| `npm run test:e2e` | Playwright flows at 375 px and 1280 px. Every outside call is stubbed, so no AI credits are spent. Install the browser once with `npx playwright install chromium`. It reuses a dev server already running on port 3001; start one and let it load first, or the first tests may time out on a cold compile. |
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint. |

## How a question flows

1. The browser keeps the care data (medicines, doses, refills) in `localStorage`.
2. On each question it sends the chat messages plus a `careContext` snapshot to `POST /api/chat`.
3. The route validates `careContext` against the contract and passes it to the model as read-only data.
4. The model answers with an OpenUI screen, which the shell renders in the answer view.
5. Taps inside a screen (a dose, Apply, Mark ordered) change the store directly; no model call. Answers reopened from History never offer a live Apply.

## Discharge photos

"Upload photo" accepts JPEG, PNG or WebP. The browser shrinks it to at most 1600 px on the longest side, sends it to `/api/discharge/extract` as a JPEG data URL, and keeps it in memory only, so it is gone after a reload (the reviewed lines stay).

## Reset

☰ menu → **Reset demo data** puts the sample data back, after asking first.

## Discharge review without the backend

`POST /api/discharge/extract` is not built yet. In `npm run dev` only, add `?mock=<scenario>` to the page URL
(for example `/?mock=ok`, `?mock=illegible`, `?mock=nothingFound`, `?mock=gateway`; the full list is in
`src/lib/care/fixtures.ts`). Extraction then answers from the contract mocks and goes through the same response
checks as the real route. The production build drops this switch.
