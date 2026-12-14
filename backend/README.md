# Backend

Porchlight's server code currently runs **inside the Next.js app in [`../frontend`](../frontend)**, as API routes. The whole app deploys to Railway as one service (decision D9 in [docs/PLAN.md](../docs/PLAN.md)). This folder exists so the server side has its own home when it is split out.

## Where the server code is today

| Path (in `frontend/`) | What it does |
|---|---|
| `src/app/api/chat/route.ts` | `POST /api/chat`: validates the request and the browser's `careContext`, streams the model's answer from the OpenUI Cloud Gateway, and stores the turn. |
| `src/app/api/frontend-token/route.ts` | `POST /api/frontend-token`: mints the short-lived token the browser uses to read its own chat history. |
| `src/lib/openui.ts`, `src/lib/history.ts`, `src/lib/models.tsx` | Server-side OpenUI client, visitor id, thread ownership checks, allowed models. |
| `src/lib/chat-input.ts`, `limits.ts`, `guardrail.ts`, `security-log.ts`, `src/proxy.ts` | Request checks, daily limits, the advice check, security log lines, and the 404 for pages nobody should reach. |
| `src/lib/care/types.ts` | The zod schemas shared by client and server (the contract's single source of truth). |

Request and response shapes, error codes and limits are defined in [docs/API_CONTRACT.md](../docs/API_CONTRACT.md). If the code and the contract disagree, the contract wins.

## Environment

The server reads `THESYS_API_KEY` (required), and `APP_ID` (required). Each browser's chat history is scoped by the `cl_vid` visitor cookie. Keys are server-side only and are set in Railway by the project owner, never committed. See [`frontend/.env.example`](../frontend/.env.example).

## To build next

From the status table at the top of [docs/API_CONTRACT.md](../docs/API_CONTRACT.md):

1. Railway: the `prebuild` script and the deploy itself (§2.6). Everything else in the contract is built; the extract route still needs one run against the real Gateway.

## Security notes

- `npm audit` reports 4 high findings through `@openuidev/react-headless` (a nested `zod`, no fix yet). It runs in the browser, not on the server. Re-run `npm audit --omit=dev` before each deploy.
- Never deploy a local `.next/` build: `.next/standalone/` holds a copy of `.env`. Deploy from git (Railway builds its own).
- Set alert rules on the log lines described in API_CONTRACT §2.8.

## Planned

Phase 3 of the plan may move these routes into a standalone service here. Until then, add no code to this folder.
