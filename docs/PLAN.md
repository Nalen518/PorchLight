# Porchlight: Build Plan

**Burn The Chat, Application track. Solo build. Deadline Dec 20, 11:59 PM PT.**
Status as of Dec 14. Labels: **[V]** checked in docs or code, **[A]** assumption.

## Pitch (one sentence a judge can repeat)
> Porchlight turns Dad's hospital discharge sheet into a checked medication list and a daily care screen: the first 30 days home, without the mix-ups.

## Who it's for
An adult child managing a parent's medications after a hospital stay, often from another city.
- 63M US family caregivers (AARP 2025).
- About 40% of older adults make a medication error within a week of discharge (JGIM 2025, via AARP).

## Why we win against the competition
Kinly, Together, Zenia, Caring Village and CircleCare already do reminders, pill-bottle scans and family sharing.
- **[A]** From their listings, none of them shows **what changed after a hospital stay**: medications started, stopped or changed, and the ones **the sheet never mentions**. We have not used the apps ourselves.
- **Closer competitors (found Dec 15):**
  - **Tend: Recovery Care** (App Store id6760955362): caregivers upload discharge paperwork and Tend turns it into a daily plan.
  - **Discharge Buddy**, a lablab.ai hackathon project.
  - So "turn discharge papers into a plan" is **not** unique. Our edge is narrower: the **NOT MENTIONED** check (medications on Dad's list that the sheet leaves out) and **confirm-each-line** before anything changes. We pitch those two, not the upload. [A]: we only read Tend's store description.
- Missed and mismatched medication changes are one of the documented hazards at discharge (PMC9590396).
- We do **not** claim Porchlight prevents the 40% figure. Before that figure goes on the title card, check it against the JGIM paper itself, not only AARP's summary.

## How the app is built (key choice)
**The model picks the screen. The store owns the data.**
- Components read medication data from a local store (`zustand` with persistence in `localStorage`).
- The model never writes a medication name or dose into a component's props. It only picks the component and passes ids or settings.
- The diff (new / stopped / changed / not mentioned) is computed by **our code**, not by the model.

This rule is the guardrail for medical safety.

## MVP scope (the 5 components)
| # | Component | What it does |
|---|---|---|
| 1 | `TodaySchedule` | Today's doses grouped by time slot. Tap to mark taken or skipped. |
| 2 | `RefillAlert` | Medications running low. Buttons for "Ordered" and "Picked up". |
| 3 | `DischargeReview` | **The headline feature.** Paste text or a photo → extract → diff → confirm each line → apply. |
| 4 | `CareSettings` | A typed request proposes a settings change. The user taps Apply. |
| 5 | `VisitBrief` | One-page brief for the follow-up appointment, built from the store. Copy or print. |

Plus:
- Seed data: "Dad", 5 medications, 3 days of history.
- A "Load sample discharge" button.
- Branding: name, starter prompts, disclaimer.

Full details are in [SRD.md](SRD.md). Routes and schemas are in [API_CONTRACT.md](API_CONTRACT.md).

## Progress on Dec 14
- **Frontend: done** and pushed to `Development`. All 5 components, the Home shell, History, photo upload (in memory only), Reset demo data, and loading, empty and error states. 95 browser tests (375 and 1280 px) and 35 unit tests pass.
- **Checkpoints:**
  - **CP0:** passed Dec 12.
  - **CP1:** passed. "What does Dad need today?" showed `TodaySchedule` 5 of 5, and ticks survive a reload.
  - **CP2:** passed against the contract mocks (sample text → review → confirm all → Apply → `TodaySchedule` shows the changes). **Still open against the real route.**
  - **CP3:** passed Dec 14. Each of the 5 demo prompts showed the right screen 5 of 5 (25 Gateway calls). Settings always proposed "09:00".
  - **CP4:** not started; needs the backend.
- **Backend: next.** `/api/discharge/extract` (text, then photo), the visitor ID cookie, rate limits, `DEMO_LOCKED`, and Railway. See the status table at the top of API_CONTRACT.md.
- **Merge and deploy:** `Development` goes to `main` and Railway after the backend works (decided Dec 14).

## Spike results: Dec 12 (CP0 PASSED)
| Check | Result | Evidence |
|---|---|---|
| **CP0a**: read the photo into JSON | **PASS.** 3 of 3 photo runs and 1 text run: all 5 medications correct, with stop and take sorted correctly. The deliberately blurred atorvastatin dose came back `null`, `legible:false` with a warning in **3 of 3** runs. Took 10–15 s. | `spike/extract.mjs`, `public/sample-discharge.jpg` |
| CP0a detail | **`generateObject` (structured output) FAILED** with "could not parse the response". **Asking for plain-text JSON and parsing it with zod works.** Images must be sent as a `{ type: "file", mediaType: "image/jpeg" }` part. The `"image"` part type is deprecated in the installed AI SDK. | API_CONTRACT §2.2 updated |
| **CP0b**: `TodaySchedule` renders and saves | **PASS.** The right component appeared in 4 of 4 schedule questions, and the model set `focusSlot` correctly for "tonight" and "morning". A tap survived a full page reload. The 5th question asked for ibuprofen dosing and was correctly **refused**, with "ask his pharmacist or doctor" and no dose. No console errors. | Live run in the in-app browser |
| **CP0c**: care data as a second system message | **PASS.** A made-up medication ("Zebrafloxin") that exists only in the care data showed up in the answer, along with the correct count. | `spike/context.mjs` |
| Gateway calls used | About 11 | |
| Found along the way | `.env` starts with a UTF-8 byte-order mark (BOM). Next.js reads it fine, but `node --env-file` doesn't. The spike scripts strip it. | |

## Nice-to-haves (only after CP3 passes)
- `MedInfo` card: openFDA label text shown word for word.
- Share the brief with a sibling (a `mailto:` link).
- A change history timeline.
- A tracker for prescriptions transferred after a pharmacy closes.
- A Part D cost-cap meter.
- Export the brief as PDF.

## Day-by-day plan
| Day | Work | Checkpoint (pass/fail) |
|---|---|---|
| **Dec 12 (today)** | **Spike.** (a) Send a sample discharge photo through the Gateway and get JSON back. (b) Register one custom component (`TodaySchedule`), render it from a prompt, and check a tick survives a page reload. | **CP0:** (a) photo extraction gets every medication name right in 3 of 3 runs. (b) the component renders in 4 of 5 runs. (c) the care data reaches the model as a second system message: "how many active meds?" is answered correctly. If (c) fails, use the user-message fallback in API_CONTRACT §2.1. **If (a) fails:** cut photo input (D6 fallback). **If (b) fails:** stop and rethink before building more. |
| Dec 13 | **Shell (D10):** a home view with `TodaySchedule`, `RefillAlert` and an ask bar. Store and types, seed data, `computeDiff()` and its test, send care context to `/api/chat`, branding. | `npm run typecheck` passes and the diff test passes. Asking a question replaces the main screen with the answer. |
| Dec 14 | `TodaySchedule` and `RefillAlert` | **CP1:** "What does Dad need today?" shows `TodaySchedule` in 4 of 5 runs, and ticks survive a reload |
| Dec 15 | `/api/discharge/extract` for text, and `DischargeReview` with confirm-each-line and Apply | **CP2:** sample text → review → confirm all → Apply, and `TodaySchedule` shows the changes |
| Dec 16 | Photo path with guardrails (if CP0a passed), and `CareSettings` | The photo of the sample sheet gives the same result as the text; a "? check" line blocks Apply |
| Dec 17 | `VisitBrief`. Tune the prompt (`additionalRules` plus 2 examples). Run each demo prompt 5 times. | **CP3:** each of the 4 demo prompts shows the right screen in at least 4 of 5 runs |
| Dec 18 | Empty, loading and error states. Disclaimer. Check mobile width and dark mode. **Deploy to Railway (D9):** you set `THESYS_API_KEY` and `APP_ID` in Railway yourself; I never handle keys. Add the visitor ID and rate limit. **Feature freeze at 6 PM.** | No console errors along the demo path. The live link works in a private window, and two different browsers each get their own data and history. |
| Dec 19 | Fix bugs. Rehearse the demo 10 times. Write the README (setup, safety notes). Record a backup take of each demo moment. | **CP4:** 3 clean end-to-end runs in a row |
| Dec 20 | Record the 60s video, push the repo, submit **once**, then post on X and LinkedIn tagging @openuidev. Target finishing before 6 PM PT. | Entry submitted, post live and checked |

**API budget [V]:** 3,000 calls a month. Plan for about 60 a day: spikes and checkpoints use about 20 runs each. Each discharge extraction costs 1 extra call.

## Cut order (first to go when we're late)
1. Photo input. Pasting text and "Load sample" stay.
2. Nice-to-haves (not started until CP3 passes).
3. `VisitBrief`. Replace it with built-in components the model already has. (This moved up because the shell in D10 costs about a day.)
4. `CareSettings`. Settings stay at their defaults.
5. `RefillAlert`. Fold it into `TodaySchedule` as a badge.

`DischargeReview` and `TodaySchedule` are never cut. Together they are the product.

## The 60-second demo (4 moments)
| Time | Typed or clicked | What appears on screen |
|---|---|---|
| 0–5s | Title card | "40% of seniors make a medication error within a week of leaving hospital." |
| 5–25s | "Dad's coming home, here are his discharge papers" → photo of the sheet | `DischargeReview`: photo on the left, lines on the right marked NEW / STOPPED / CHANGED / **NOT MENTIONED: ask the pharmacist**. One line says "? check" and blocks Apply until it's fixed. Then the user confirms each line and taps Apply. |
| 25–40s | "What does Dad need today?" | `TodaySchedule` already shows the new medication and has dropped the stopped one. Tap ✓ on the morning dose. |
| 40–50s | "He wakes at 9 now, move his morning pills" | `CareSettings` shows morning 08:00 → 09:00. Tap Apply, and the schedule changes time. |
| 50–60s | "Prep me for Dr. Lee on Friday" → reload the page | `VisitBrief`: changes since discharge, missed doses, and questions for the doctor. The reload shows everything is still there. End card: "Porchlight: the first 30 days home." |

**Backup demo if photo input fails:** in the 5–25s moment, tap "Load sample discharge", which uses pasted text. The rest of the demo stays the same.

## Top 3 risks
| Risk | Early warning | What we do |
|---|---|---|
| The model picks the wrong component or invents props | CP0b or CP1 under 4 of 5 | Sharpen component descriptions, add `additionalRules` with one example per demo prompt, or switch to a stronger free Gemini model in the model menu |
| Photo extraction misreads a medication or dose | CP0a fails, or a "? check" line appears on the clean sample | Confirm-each-line already blocks bad data. If it misreads often, cut photo input (cut order #1). |
| Running out of time (Dec 11 is already lost) | Any checkpoint misses its day | Apply the cut order the same evening. Don't push a missed checkpoint to the next day without cutting something. |

## Open questions
| Question | How we'll answer it | By when |
|---|---|---|
| Does the Gateway accept image input with the free Gemini model? | **Yes** (CP0a, Dec 12) | Done |
| Does the Gateway support JSON / structured output for `/api/discharge/extract`? | **No.** Ask for JSON in plain text and parse it with zod (CP0a, Dec 12). | Done |
| Does the `useTriggerAction` hook let a component send a follow-up chat message? | **Yes.** Used by [See today's schedule], [Check a discharge sheet] and [Ask again]. | Done |
| What counts as an "accepted build"? Optional to ask. | Discord | Before Dec 19 |

## Decision log
| ID | Decision | Why | Cost |
|---|---|---|---|
| D1 | Application track | Your choice | No other track prizes |
| D2 | Shortlist Porchlight and SubSweep | Your choice | Ideas 3–5 dropped |
| D3 | Porchlight, logistics only, never dosing advice | Rocket Money's Rowan already does SubSweep's job | Medical wording has to stay careful |
| D4 | Headline feature is the discharge diff | No competitor has it, and the 40% error rate makes the case | We have to parse messy discharge text |
| D5 | Whole product covers the hospital-to-home period | A sharper pitch; the daily schedule brings people back | Fewer people need it at any given time |
| D6 | Paste text and photo | Your choice: people want the simplest input | Photo through the Gateway is unverified. It's cut #1. |
| D7 | Confirm each line before anything changes | We use a model from a provider and can't train or check it | One extra click per line |
| D8 (**accepted**) | The model picks the screen and the store owns the data. The diff is computed in code. | The model can't invent a medication on screen | Components are tied to our store |
| D9 (**revised, accepted**) | **The whole Next.js app is deployed on Railway**, so there's a live link. Care data stays in each visitor's browser (`localStorage`). No database, no login. | Your choice. A live link people can try is a bonus [V] and helps Hottest Build votes. Without a login, a database wouldn't sync between devices anyway. | About +0.25 day. Uses Railway's $5 / 30-day trial [Railway docs], so the link may go down after the trial. A public link needs a visitor ID per browser and a rate limit (API_CONTRACT §2.6). |

| D11 | Sample data stays as it is: Ibuprofen is not on Dad's list (the sheet's STOP line is "not on Dad's list"), Lisinopril starts at 5 mg (the sheet raises it to 10 mg), and the refill card shows "30-day supply" rather than a pharmacy name. Merge to `main` and deploy only after the backend works. | Your choice, Dec 14. Each keeps the screens to what the data proves, and the 5 → 10 mg change stays in the demo. | Some frames differ from Figma (its "5 changes saved" and pharmacy line). |
| D10 | **App shell: home screen plus an ask bar.** On opening, the app shows today's schedule and refill alerts drawn straight from the store. Each answer takes over the main screen, and past answers sit in a side history. | Your choice. The track says "not a chat window with a few components dropped in" [V]. | About +1 day. `VisitBrief` moves up the cut order to #3. |

## Track fit, rescored after the hospital-to-home pivot (Application track, 1–10)
| Criterion | Score | Evidence |
|---|---|---|
| Usefulness | 8 | A documented, frequent harm at discharge, plus a daily reason to open the app |
| Interface fit | 8 | 5 distinct screens, each mapped to a kind of question. It drops to 6 if the app still *looks* like a chat thread (open question Q-shell). |
| UX polish | 7 | Confirm-each-line adds work for the UI. Scope is held to 5 components so there's time to polish. |

**Least sure about:** interface fit. It depends on the shell decision and on CP3.
