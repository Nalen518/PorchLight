# Porchlight

Porchlight helps family caregivers through the first 30 days after a parent leaves hospital:

1. It turns a discharge sheet (pasted text or a photo) into a medication list the caregiver checks line by line.
2. It runs the daily dose schedule and refill reminders from that list.
3. It prepares the brief for the follow-up visit.

Built for the Burn The Chat hackathon (OpenUI, Application track).

## How OpenUI is used

Every answer is a generated [OpenUI](https://www.openui.com) screen. The model does not write text for the caregiver to read; it picks one of five screens from our component library (`TodaySchedule`, `DischargeReview`, `RefillAlert`, `CareSettings`, `VisitBrief`), and the app draws it. The home view needs no model call at all. Taps inside a screen (a dose, Apply, Mark ordered) change the app's own store directly.

## Safety and privacy

- **Logistics only.** Porchlight never gives dosing, interaction or clinical advice. It tells you to ask a pharmacist or doctor, and every screen says it is not medical advice. A guardrail logs any answer that looks like advice.
- **The model picks the screen; the app owns the data.** Medicine names and doses on screen come from the app's own store, never from the model. A discharge sheet changes nothing until the caregiver confirms each line and presses Apply. For pasted text, any line the model reports that is not on the sheet is marked "? check".
- **Care data stays in your browser** (`localStorage`). Nothing about the patient is saved on the server. Discharge photos are kept in memory only.
- **Use the sample data.** "Dad" and his medicines are invented. Don't enter a real person's details on a public link.
- **Abuse limits.** Daily limits per visitor, per IP address and for the whole app; a kill switch; input size and type checks; no tools for the model; security events logged without any content.
- **Keys stay on the server.** `THESYS_API_KEY` is read only by the API routes and is never committed.

## How it is built

One Next.js app in [`frontend/`](frontend/) (React, TypeScript, zod). It runs in two places:

| Where | What it does |
|---|---|
| Vercel | Serves the pages and forwards `/api/*` to the API. Holds no secrets. |
| Railway | Runs the API routes (`/api/chat`, `/api/discharge/extract`, `/api/frontend-token`, `/api/health`), the limits and the keys. |

Locally, one `npm run dev` runs both.

## Quick start

Requires Node.js 24 and npm.

```bash
cd frontend
cp .env.example .env      # then fill in THESYS_API_KEY and APP_ID
npm install
npm run dev               # http://localhost:3000
```

## Settings

| Variable | Where | What it does |
|---|---|---|
| `THESYS_API_KEY`, `APP_ID` | Railway, local | Required. The server will not start without them. |
| `DEMO_LOCKED=1` | Railway | Pauses the model routes ("Demo paused"). |
| `API_ORIGIN` | Vercel | The Railway API address; turns the app into the front door. |
| `EDGE_SECRET` | Vercel and Railway | The same random string on both, so the API trusts the visitor IP the front door passes on. |

## Checks

From `frontend/`:

```bash
npm test             # unit tests (node --test)
npm run test:e2e     # Playwright flows at 375 px and 1280 px, all network stubbed
npm run typecheck
npm run lint
npm run build
```

The browser tests never call the real AI Gateway or OpenUI Cloud, so they cost nothing to run. Start `npm run dev -- -p 3001` first and let it load once: Playwright reuses that server.
