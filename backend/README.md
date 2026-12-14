# Backend

CareLoop's server code currently runs **inside the Next.js app in [`../frontend`](../frontend)**, as API routes. The whole app deploys to Railway as one service (decision D9 in [docs/PLAN.md](../docs/PLAN.md)). This folder exists so the server side has its own home when it is split out.

## Where the server code is today

| Path (in `frontend/`) | What it does |
|---|---|
| `src/app/api/chat/route.ts` | `POST /api/chat`: validates the request and the browser's `careContext`, streams the model's answer from the OpenUI Cloud Gateway, and stores the turn. |
| `src/app/api/frontend-token/route.ts` | `POST /api/frontend-token`: mints the short-lived token the browser uses to read its own chat history. |
| `src/lib/openui.ts`, `src/lib/history.ts`, `src/lib/models.tsx`, `src/lib/tools.ts` | Server-side OpenUI client, thread ownership checks, allowed models and tools. |
| `src/lib/care/types.ts` | The zod schemas shared by client and server (the contract's single source of truth). |

Request and response shapes, error codes and limits are defined in [docs/API_CONTRACT.md](../docs/API_CONTRACT.md). If the code and the contract disagree, the contract wins.

## Environment

The server reads `THESYS_API_KEY` (required), and `APP_ID` (required). Each browser's chat history is scoped by the `cl_vid` visitor cookie. Keys are server-side only and are set in Railway by the project owner, never committed. See [`frontend/.env.example`](../frontend/.env.example).

## To build next

From the status table at the top of [docs/API_CONTRACT.md](../docs/API_CONTRACT.md):

1. `POST /api/discharge/extract` (§2.2). The frontend already calls it and handles every status in the contract. The exact success and error bodies it expects are the mocks in `src/lib/care/fixtures.ts`.
2. The `cl_vid` visitor ID cookie for `/api/frontend-token` and `ownsThread()` (§2.3).
3. Railway: `prebuild`, per-visitor rate limits and `DEMO_LOCKED` (§2.6).

## Planned

Phase 3 of the plan may move these routes into a standalone service here. Until then, add no code to this folder.
