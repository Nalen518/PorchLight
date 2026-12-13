# CareLoop

CareLoop helps family caregivers through the first 30 days after a parent leaves hospital:

1. It turns a discharge sheet into a medication list the caregiver checks line by line.
2. It runs the daily dose schedule and refill reminders from that list.
3. It prepares the brief for the follow-up visit.

Every answer is a generated [OpenUI](https://www.openui.com) screen. CareLoop handles logistics only: it never gives dosing, interaction or clinical advice.

Built for the Burn The Chat hackathon (OpenUI, Application track).

## Repository layout

| Folder | What it holds |
|---|---|
| [`frontend/`](frontend/) | The Next.js app: the CareLoop UI and, for now, its API routes (`/api/chat`, `/api/frontend-token`). |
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

The browser tests never call the real AI Gateway or OpenUI Cloud, so they cost nothing to run.
