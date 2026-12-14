# Porchlight

Porchlight helps family caregivers through the first 30 days after a parent leaves hospital:

1. It turns a discharge sheet into a medication list the caregiver checks line by line.
2. It runs the daily dose schedule and refill reminders from that list.
3. It prepares the brief for the follow-up visit.

Every answer is a generated [OpenUI](https://www.openui.com) screen. Porchlight handles logistics only: it never gives dosing, interaction or clinical advice.

Built for the Burn The Chat hackathon (OpenUI, Application track).

## Status (Dec 14)

- **Frontend: done.** Home, History, and the 5 screens the model picks from: today's schedule, discharge review (paste text or photo), refills, settings and the visit brief. Each demo prompt picked the right screen in 5 of 5 runs with the real model.
- **Backend: in progress.** `POST /api/discharge/extract` is not built yet, so "Check it" on the discharge review shows an error. In development, `?mock=ok` stands in for it (see [frontend/README.md](frontend/README.md)). What's left is listed at the top of [docs/API_CONTRACT.md](docs/API_CONTRACT.md).

## Safety and privacy

- **Logistics only.** Porchlight never gives dosing, interaction or clinical advice. It tells you to ask a pharmacist or doctor. Every screen carries "Porchlight organises information. It is not medical advice."
- **The model picks the screen; the app owns the data.** Medicine names and doses on screen come from the app's own store, never from the model. A discharge sheet changes nothing until you confirm each line and press Apply.
- **Your care data stays in your browser** (`localStorage`). Nothing about the patient is saved on the server. Discharge photos are kept in memory only and are gone after a reload.
- **Use the sample data in demos.** "Dad" and his medicines are invented. Don't enter a real person's details on a public link.
- **Keys stay on the server.** `THESYS_API_KEY` is read only by the API routes and is never committed.

## Repository layout

| Folder | What it holds |
|---|---|
| [`frontend/`](frontend/) | The Next.js app: the Porchlight UI and, for now, its API routes (`/api/chat`, `/api/frontend-token`). |
| [`backend/`](backend/) | Where the server code is documented. It still runs inside `frontend/`; see [backend/README.md](backend/README.md). |
| [`docs/`](docs/) | Requirements ([SRD](docs/SRD.md)), delivery plan ([PLAN](docs/PLAN.md)) and the API contract ([API_CONTRACT](docs/API_CONTRACT.md)). |

## Quick start

Requires Node.js 24 and npm.

```bash
cd frontend
cp .env.example .env      # then fill in the values, see frontend/README.md
npm install
npm run dev               # http://localhost:3000
```

## Branches

| Branch | Use |
|---|---|
| `Development` | Day-to-day work. Every change lands here first. |
| `main` | Deploys. Updated from `Development` only once a phase is finished and checked. |

## Checks

From `frontend/`:

```bash
npm test             # unit tests (node --test)
npm run test:e2e     # Playwright flows at 375 px and 1280 px, all network stubbed
npm run typecheck
npm run lint
npm run build
```

The browser tests never call the real AI Gateway or OpenUI Cloud, so they cost nothing to run. Start `npm run dev -- -p 3001` first and let it load once: Playwright reuses that server, and a cold one can make the first tests time out.
