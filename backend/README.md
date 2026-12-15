# Backend

Porchlight's server code runs as API routes inside the Next.js app in [`../frontend`](../frontend), so there is one app and one build. On the live site the API runs on **Railway**, and the pages on **Vercel** forward `/api/*` to it. This folder explains the backend and points to where each part lives.

## Routes

| Route | What it does | Errors |
| :--- | :--- | :--- |
| `POST /api/chat` | Checks the request, then streams the model's answer (an OpenUI screen) and saves the turn to the visitor's chat history. The model has no tools. | 400 bad request, 404 thread isn't theirs, 413 too large, 429 daily limit, 502 history unreachable, 503 demo paused |
| `POST /api/discharge/extract` | Reads a pasted discharge sheet (20 to 20,000 characters) or a photo (JPEG, PNG or WebP, up to 4 MB) with one model call, and returns the medicines exactly as written. | 400, 413, 415 wrong photo type, 422 no medicines found, 429, 502, 503 |
| `POST /api/frontend-token` | Gives the browser a short-lived token to read its own chat history, and nobody else's. | 429, 502 |
| `GET /api/health` | `{ ok, env, demoLocked }`. No outside calls and no secrets. | none |

Every error is `{ "error": { "message": "…", "type"?: "…" } }`. Messages are written for a person and never contain stack traces, file paths or internal addresses.

## What it checks before it calls the model

- **Chat body:** at most 100 KB (cut off while it is being read, even when no length is declared). Only `user` and `assistant` messages, at most 40, every part has a type, user messages hold text only. A `system` message is refused, so nobody can override the rules. The care snapshot must match its schema and stay under 8 KB.
- **Sheet body:** a photo's first bytes must match its claimed type, the size is checked before decoding, and a bad request never uses up the daily limit.
- **Thread:** it must belong to the visitor. The visitor is an anonymous id in an `httpOnly` cookie (`cl_vid`); anything that is not one of our UUIDs is replaced.
- **Daily limits**, counted per visitor, per IP address and for the whole app, checked before any outside call:

  | Route | Per visitor | Per IP | Whole app |
  | :--- | ---: | ---: | ---: |
  | `/api/chat` | 30 | 60 | 100 |
  | `/api/discharge/extract` | 10 | 20 | 30 |
  | `/api/frontend-token` | 200 | 300 | 3,000 |

  Over a limit gives `429`. `DEMO_LOCKED=1` pauses the two model routes with `503 Demo paused`. Counts are in memory and reset at midnight UTC and on every restart.

## Guardrails and failures

- **Time limits** on every outside call: 10 s for OpenUI Cloud, 90 s for a chat answer, 45 s for a sheet. The sheet call is made once, with no retries.
- **Sheet guardrail:** for pasted text, a line whose quote is not on the sheet is returned with `legible: false`, so the app shows "? check". Field sizes are limited, and over a limit counts as a failed read.
- **Answer guardrail:** a chat answer that looks like dosing advice is flagged in the log. The model's rules also ban advice and anything off topic.
- **Failures degrade, they don't invent.** If the model or OpenUI Cloud is down, the route returns a clear error. It never returns made-up data as if it were live.
- **Hidden pages:** `/admin`, `/.env`, `/.git` and similar paths answer with the same 404 as any unknown page ([`proxy.ts`](../frontend/src/proxy.ts)).
- **Startup:** the server refuses to start without `THESYS_API_KEY` and `APP_ID`.

## Security log

One JSON line per event, with IP addresses and visitor ids hashed and no message, sheet or photo content: `request_rejected`, `rate_limited`, `app_cap_hit`, `demo_locked`, `thread_forbidden`, `cloud_failed`, `gateway_failed`, `guardrail_flag`, `probe`.

## Settings

| Variable | Where | What it does |
| :--- | :--- | :--- |
| `THESYS_API_KEY`, `APP_ID` | API host | Required. Server side only, never committed. |
| `DEMO_LOCKED=1` | API host | Pauses the model routes. |
| `API_ORIGIN` | Vercel (front door) | The Railway API address. Setting it makes the app forward `/api/*` and hold no secrets. |
| `EDGE_SECRET` | Vercel and Railway | The same random string on both. The API trusts the visitor IP from the front door only when this matches. |

## Where the code is

| What | Path |
| :--- | :--- |
| The four routes | [`frontend/src/app/api/`](../frontend/src/app/api/) |
| Chat request checks | [`frontend/src/lib/chat-input.ts`](../frontend/src/lib/chat-input.ts) |
| Sheet route logic and its guardrail | [`frontend/src/lib/care/extract-server.ts`](../frontend/src/lib/care/extract-server.ts) |
| Daily limits and the kill switch | [`frontend/src/lib/limits.ts`](../frontend/src/lib/limits.ts) |
| Body reader with a size cap | [`frontend/src/lib/read-capped.ts`](../frontend/src/lib/read-capped.ts) |
| Visitor cookie and thread ownership | [`frontend/src/lib/openui.ts`](../frontend/src/lib/openui.ts) |
| Answer guardrail | [`frontend/src/lib/guardrail.ts`](../frontend/src/lib/guardrail.ts) |
| Security log and visitor IP | [`frontend/src/lib/security-log.ts`](../frontend/src/lib/security-log.ts) |
| Hidden pages and forwarding to the API | [`frontend/src/proxy.ts`](../frontend/src/proxy.ts) |
| Startup check | [`frontend/src/instrumentation.ts`](../frontend/src/instrumentation.ts) |

The tests sit next to each file as `*.test.ts`. Run them with `npm test` in `frontend/` (80 unit tests).
