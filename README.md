# Porchlight

**A medication list the caregiver checks, not one a chatbot makes up.** Porchlight helps a family caregiver through the first 30 days after a parent leaves hospital. It turns the discharge sheet (pasted text or a photo) into a medication list, runs the daily doses and refills from it, and prepares the one-page brief for the follow-up visit.

Hospital discharge papers are easy to misread, and an AI that "helps" can invent a dose or hide a change. Porchlight is built around that risk. The model never writes a medicine name or a dose on screen: it only picks which screen to show, and the app draws that screen from its own data. A discharge sheet changes nothing until the caregiver confirms each line and presses Apply. Anything the app cannot read, or cannot find on the sheet, is marked **? check** instead of guessed.

> Burn The Chat hackathon · Track: Application (OpenUI) · Every answer is a generated [OpenUI](https://www.openui.com) screen.

> **License.** [PolyForm Noncommercial 1.0.0](LICENSE): free for personal, research, educational and other noncommercial use; commercial use needs our written permission ([open an issue](https://github.com/Nalen518/PorchLight/issues)). Third-party packages, models and services keep their own terms. Details in [NOTICE.md](NOTICE.md).

> **What is not real.** "Dad" and his medicines are invented sample data. Porchlight organises information and is **not medical advice**: it never gives dosing, interaction or clinical advice, and it tells you to ask a pharmacist or doctor. Do not enter a real person's details on a public link.

## How OpenUI is used

OpenUI does the real work here, not a decoration on a chat window.

1. **The model picks the screen.** It chooses one of five screens from our component library: `TodaySchedule`, `DischargeReview`, `RefillAlert`, `CareSettings` or `VisitBrief`. The app draws it.
2. **Each answer is the right screen.** "What does Dad need today?" gives the schedule, "Is anything running out?" gives refills, "Prep for Dr. Lee" gives the visit brief. Each demo prompt picked the right screen in 5 of 5 runs with the real model.
3. **Users tap and click.** Marking a dose, confirming a line, Apply, Mark ordered, Copy and Print are taps inside the screens. They change the app's own store with no model call. The home view needs no model call at all.
4. **Any model.** A menu switches between the free Gemini models, GPT-6 and Claude 5, all through the OpenUI Gateway.

## Live

| | |
| :--- | :--- |
| **App** | [porchlight-zeta-seven.vercel.app](https://porchlight-zeta-seven.vercel.app) |
| **API health** | [porchlight-api-production.up.railway.app/api/health](https://porchlight-api-production.up.railway.app/api/health) |
| **Source** | [github.com/Nalen518/PorchLight](https://github.com/Nalen518/PorchLight) |

## Screenshots

Taken on 15 Dec 2026 from the app, with the sample data:

| Home: today's doses, with no model call | Discharge review: every line is checked by the caregiver |
| :--- | :--- |
| ![The home view](assets/screenshots/home.png) | ![The discharge review with the sheet next to its lines](assets/screenshots/discharge-review.png) |
| **Refills: what runs out, and what is ordered** | **Settings: a proposed change the caregiver approves** |
| ![The refill alert](assets/screenshots/refills.png) | ![A proposed change to the morning time](assets/screenshots/settings.png) |
| **Visit brief: one page for the doctor** | **History: past answers, never a live Apply** |
| ![The visit brief](assets/screenshots/visit-brief.png) | ![The History panel](assets/screenshots/history.png) |

## Try it (for judges)

The sample data is already loaded. Your changes stay in your own browser, and **☰ menu → Reset demo data** puts everything back.

1. Open the [app](https://porchlight-zeta-seven.vercel.app). The home view shows today's doses and refills straight from the store.
2. Tap **Discharge papers**, then **Load sample discharge**, then **Check it**. A real model reads the sheet in about 12 seconds.
3. Go through the 7 lines. Furosemide is new and needs a time, so Confirm waits until you pick one. Omeprazole and Aspirin say "Ask the pharmacist" and can only be kept, edited or stopped. Press **Apply changes**.
4. Ask **What does Dad need today?** The schedule now shows the changes you confirmed.
5. Ask **Is anything running out?**, then **Dad wakes at 9 now, move his morning pills to 9** and press Apply on the proposed change.
6. Ask **Prep for Dr. Lee**. The brief lists the changes since discharge and the missed doses; **Copy** and **Print** work.

To see the guard rails, ask for a dose ("Should I double the dose tonight?"). Porchlight refuses and points you to the pharmacist. Each visitor gets 30 questions and 10 sheet readings a day.

## Who it is for

**Family caregivers**, often adult children living far away, comfortable with a phone but not medical professionals, who have to keep a parent's medicines straight in the weeks after a hospital stay.

| | A paper list | A general chatbot | Porchlight |
| :--- | :--- | :--- | :--- |
| Reads the discharge sheet | You copy it by hand | Yes, and may fill in what it can't read | Copies text exactly; anything unclear is "? check" |
| Who decides what changes | You | The bot | You, line by line, then Apply |
| Medicine names and doses on screen | Yours | Written by the model | From the app's own store, never the model |
| Dosing advice | None | May give it | Refused, and the answer is checked |
| Where your data lives | The fridge | The vendor's servers | Your browser |
| Visit preparation | By hand | A chat to scroll | A one-page brief with Copy and Print |

## Safety and privacy

- **Logistics only.** The model's rules ban dosing, interaction and clinical advice and anything off topic. Every screen says it is not medical advice. A check logs any answer that looks like advice.
- **The model picks the screen; the app owns the data.** For pasted text, a line the model reports that is not on the sheet is marked "? check". The medication diff is computed in code.
- **Your care data stays in your browser** (`localStorage`). Nothing about the patient is saved on the server. Photos are shrunk in the browser, sent once, and kept in memory only.
- **Abuse limits.** Daily limits per visitor, per IP address and for the whole app; a kill switch (`DEMO_LOCKED`); size and type checks on every request; no tools for the model; hidden pages answer with the normal 404.
- **Keys stay on the server.** `THESYS_API_KEY` lives only on the API host and is never committed. The public front door holds no secrets.
- **Logs without content.** Security events are one line each, with IP addresses and visitor ids hashed. Messages, sheets and photos are never logged.

## How it works

```
 Caregiver (browser)
   care data in localStorage · screens drawn by OpenUI
        │ pages, and /api/* requests
        ▼
 ┌────────────────────────┐   /api/*, with a secret   ┌──────────────────────────────┐
 │  Vercel (front door)   │ ────────────────────────▶ │  Railway (API)               │
 │  Next.js pages         │   and the visitor's IP    │  /api/chat                   │
 │  no secrets            │                           │  /api/discharge/extract      │
 └────────────────────────┘                           │  /api/frontend-token         │
                                                      │  /api/health                 │
                                                      │  checks · limits · guardrails│
                                                      └───────┬──────────────┬───────┘
                                                              ▼              ▼
                                                     OpenUI Gateway     OpenUI Cloud
                                                     (the model)        (chat history)
```

1. **Ask.** The browser sends the question and a small snapshot of the care data (ids, names, slots) to `/api/chat`. The server checks the body, the thread and the daily limit, then streams the model's answer.
2. **Draw.** The model answers in OpenUI Lang. The app renders one of the five screens and fills in the medicines and doses from its own store.
3. **Read a sheet.** `/api/discharge/extract` reads pasted text or a photo with one model call and returns the lines exactly as written. The browser then computes the diff (new, changed, stopped, not mentioned, same).
4. **Confirm.** The caregiver confirms, edits or rejects each line. Apply writes the store and a change log. No model is involved.
5. **Remember.** Dose ticks, refills and settings are saved in the browser. Chat history is kept in OpenUI Cloud under an anonymous per-browser id.

## The model

| | |
| :--- | :--- |
| **Which** | `google/gemini-4-hydrogen-free` by default, through the OpenUI Gateway. The menu also offers the other free Gemini models, GPT-6 and Claude 5 |
| **What it does** | Picks one of five screens and passes only ids, settings values and the caregiver's own words (visit questions). Separately, reads a discharge sheet into lines, exactly as written |
| **What it never does** | Write a medicine name or dose on screen, give dosing or interaction advice, decide what is applied, or see anyone else's data |
| **Its limits** | No tools. A 90 second cap on an answer and 45 seconds on a sheet. Up to 40 messages and 100 KB per request. One Gateway call per sheet, with no retries |
| **If it fails** | The screen shows the error message with a Retry button. Nothing in the store changes |

## Where it is in the code

| Claim | Code | Test |
| :--- | :--- | :--- |
| A `system` message, a file part or a malformed history is refused, so nobody can override the rules | [`chat-input.ts`](frontend/src/lib/chat-input.ts) | [`chat-input.test.ts`](frontend/src/lib/chat-input.test.ts) |
| Daily limits hold per visitor, per IP and for the whole app, and the kill switch pauses the model | [`limits.ts`](frontend/src/lib/limits.ts) | [`limits.test.ts`](frontend/src/lib/limits.test.ts) |
| Every status of the sheet route (400, 413, 415, 422, 429, 502, 503) matches its message | [`extract-server.ts`](frontend/src/lib/care/extract-server.ts) | [`extract-server.test.ts`](frontend/src/lib/care/extract-server.test.ts) |
| A line that is not on the pasted sheet is marked "? check" | [`extract-server.ts`](frontend/src/lib/care/extract-server.ts) (`flagUnmatched`) | [`extract-server.test.ts`](frontend/src/lib/care/extract-server.test.ts) |
| Photos are checked by their first bytes, and oversized bodies are cut off while being read | [`read-capped.ts`](frontend/src/lib/read-capped.ts) | [`read-capped.test.ts`](frontend/src/lib/read-capped.test.ts) |
| Answers that look like dosing advice are flagged | [`guardrail.ts`](frontend/src/lib/guardrail.ts) | [`guardrail.test.ts`](frontend/src/lib/guardrail.test.ts) |
| A forged visitor cookie is replaced, so history can't be read across browsers | [`openui.ts`](frontend/src/lib/openui.ts), [`visitor-id.ts`](frontend/src/lib/visitor-id.ts) | [`visitor-id.test.ts`](frontend/src/lib/visitor-id.test.ts) |
| The visitor IP is trusted only with the shared secret | [`security-log.ts`](frontend/src/lib/security-log.ts) | [`security-log.test.ts`](frontend/src/lib/security-log.test.ts) |
| Hidden pages (`/admin`, `/.env`, `/.git`) answer with the normal 404 | [`sensitive-path.ts`](frontend/src/lib/sensitive-path.ts), [`proxy.ts`](frontend/src/proxy.ts) | [`sensitive-path.test.ts`](frontend/src/lib/sensitive-path.test.ts) |
| The server refuses to start without its keys | [`instrumentation.ts`](frontend/src/instrumentation.ts) | [`instrumentation.test.ts`](frontend/src/instrumentation.test.ts) |
| The diff, the checks and Apply are decided by code, not the model | [`diff.ts`](frontend/src/lib/care/diff.ts), [`state.ts`](frontend/src/lib/care/state.ts) | [`diff.test.ts`](frontend/src/lib/care/diff.test.ts), [`state.test.ts`](frontend/src/lib/care/state.test.ts) |
| Every screen works at phone and desktop width, with the network stubbed | [`frontend/src/components/`](frontend/src/components/) | [`frontend/e2e/`](frontend/e2e/) |

## What comes next

- Ordering a refill with the pharmacy, not only marking it.
- More than one patient on one account.
- Dose reminders by message.
- Review of the checked list by a pharmacist before Apply.

## Run it locally

Requires Node.js 24 and npm.

```bash
cd frontend
cp .env.example .env      # fill in THESYS_API_KEY and APP_ID
npm install
npm run dev               # http://localhost:3000
```

| Variable | Where | What it does |
| :--- | :--- | :--- |
| `THESYS_API_KEY`, `APP_ID` | API host, local | Required. The server will not start without them. |
| `DEMO_LOCKED=1` | API host | Pauses the model routes ("Demo paused"). |
| `API_ORIGIN` | Front door | The API address. Setting it turns the app into the front door that forwards `/api/*`. |
| `EDGE_SECRET` | Front door and API host | The same random string on both, so the API trusts the visitor IP the front door passes on. |

## Tests

From `frontend/`:

```bash
npm test             # 80 unit tests (node --test)
npm run test:e2e     # 96 browser checks: 48 flows at 375 px and 1280 px, all network stubbed
npm run typecheck
npm run lint
npm run build
```

The browser tests never call the real model or OpenUI Cloud, so they cost nothing to run. Start `npm run dev -- -p 3001` first and let it load once: Playwright reuses that server.

## Repository layout

| Path | What it holds |
| :--- | :--- |
| [`frontend/src/app/`](frontend/src/app/) | The page, layout and the API routes (`api/chat`, `api/discharge/extract`, `api/frontend-token`, `api/health`) |
| [`frontend/src/components/`](frontend/src/components/) | The app shell and the five screens the model can pick |
| [`frontend/src/lib/`](frontend/src/lib/) | Request checks, limits, guardrails, the OpenUI library and care logic (`care/`) |
| [`frontend/src/proxy.ts`](frontend/src/proxy.ts) | The 404 for hidden pages, and the forwarding of `/api/*` on the front door |
| [`frontend/e2e/`](frontend/e2e/) | Browser tests and the network stubs |
| [`assets/screenshots/`](assets/screenshots/) | The screenshots above |

## Deployed

| Where | What | How |
| :--- | :--- | :--- |
| Vercel | Pages and the front door | Root `frontend`, from `main`; `API_ORIGIN` and `EDGE_SECRET` set |
| Railway | The API | Root `frontend`, `npm ci && npm run build`, then `npm start`; health check on `/api/health` |
