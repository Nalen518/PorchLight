# Porchlight: Software Requirements Document (SRD)

Version 1.1, Dec 14 (updated to match the built frontend). Related documents: [PLAN.md](PLAN.md) and [API_CONTRACT.md](API_CONTRACT.md).
Labels: **[V]** checked in the hackathon rules, the docs or the installed code. **[A]** assumption, to be confirmed by a spike.
In the Priority column, **M** means MVP (must have) and **N** means nice-to-have.

## 1. Purpose and scope
Porchlight is a web app for family caregivers during the first 30 days after a parent leaves hospital. It does three things:
1. Turns a discharge sheet (pasted text or a photo) into a medication list that the caregiver checks line by line.
2. Runs the daily schedule from that list.
3. Prepares the brief for the follow-up appointment.

Every answer is an OpenUI screen built from our component library. The app handles **logistics only**: it never gives dosing, interaction or clinical advice.

**Out of scope:** user accounts, multiple patients, push notifications, syncing between devices, pharmacy or EHR integrations, clinical advice, and languages other than English.

### Status on Dec 14
- **Frontend: built.** Every MVP requirement below is built and covered by browser or unit tests, except where a row says otherwise.
- **Backend: to build.** `POST /api/discharge/extract` (FR-2, FR-3; FR-7 and FR-8 end to end), the visitor ID (FR-45) and the rate limits (NFR-11). Until the extract route exists, "Check it" shows the error screen.
- **CP3 passed (NFR-5):** each of the 5 demo prompts showed the right screen in 5 of 5 runs with the real model.

## 2. Users and stories
**Main user: the caregiver.** An adult child, possibly living far away, comfortable with a phone but not a medical professional.

| ID | Story | Priority |
|---|---|---|
| US-1 | As a caregiver, I paste or photograph Dad's discharge sheet and see what changed (new, stopped, changed, not mentioned), so I don't carry over the wrong pills. | M |
| US-2 | As a caregiver, I confirm each line myself before anything changes Dad's list, so a misread can't reach his schedule. | M |
| US-3 | As a caregiver, I ask "what does Dad need today?" and tick doses as they're taken. | M |
| US-4 | As a caregiver, I see which medications run out soon and mark them ordered or picked up. | M |
| US-5 | As a caregiver, I type a change like "he wakes at 9 now" and approve the settings change it proposes. | M |
| US-6 | As a caregiver, I get a one-page brief for the follow-up visit: changes, missed doses, my questions. | M |
| US-7 | As a caregiver, I close the app and find everything still there tomorrow. | M |
| US-8 | As a caregiver, I see the FDA label facts for a medication, word for word. | N |

## 3. Functional requirements

### 3.1 Discharge review (the headline feature)
| ID | Requirement | Acceptance test |
|---|---|---|
| FR-1 | When the caregiver says they have discharge papers, the model shows `DischargeReview` with no `dischargeId`. That opens intake mode: a text box, **Load sample discharge**, and **Upload photo**. | The prompt "Dad's coming home, here are his discharge papers" shows the intake in at least 4 of 5 runs. |
| FR-2 | Submitting text or a photo calls `POST /api/discharge/extract`. While it runs, a loading state appears; errors show the server's message plus a Retry button. | A 413 / 422 / 502 response shows the message and Retry, and nothing is written to the store. |
| FR-3 | Extraction copies each medication's **name, strength and instructions exactly as written**. Anything it can't read is `null` with `legible: false`. The model never fills in a missing value. | On the sample sheet with one field deliberately blurred, that line comes back `legible: false` and its field is `null`. |
| FR-4 | `computeDiff(currentMeds, extracted)` runs in our code and labels each line **NEW**, **STOPPED**, **CHANGED**, **SAME** or **NOT_MENTIONED**. NOT_MENTIONED means the medication is on the current list but the sheet doesn't mention it. | The unit test covers all 5 labels and name matching (ignoring case, spaces and the brand-name suffix that follows the generic name). |
| FR-5 | SAME lines are confirmed automatically and collapsed. A NEW line can't be confirmed until the user picks its time slots, since code never guesses them. A CHANGED line shows its current slots so the user checks them again. Each line has buttons **Confirm**, **Edit** and **Reject**. A line with `legible: false` shows "? check" and can't be confirmed until it's edited. A line whose time words differ from Dad's current slots (e.g. the sheet says "evening", Dad takes it at breakfast) shows "? check" with **Keep**, **Edit** and **Stop**. A NOT_MENTIONED line shows "Ask the pharmacist: keep or stop?" with **Keep**, **Edit** and **Stop**. | Apply stays disabled while any line is still pending or "? check". |
| FR-6 | **Apply** updates the medication list: NEW lines are added, STOPPED lines become inactive, CHANGED lines update the text, and each NOT_MENTIONED line follows the caregiver's choice. It writes one change-log entry per line and marks the discharge `applied`. | After Apply, `TodaySchedule` shows the new list, and the change log has N entries. |
| FR-7 | Photo mode shows the photo next to the lines (side by side, or stacked on mobile). | A screenshot at 375 px and at 1280 px shows both. |
| FR-8 (cut #1) | Photo input accepts JPEG, PNG or WebP up to 4 MB. The browser shrinks the image so its longest side is 1600 px before upload. The image is **not** saved to `localStorage`, only kept in memory for the current session. | A 10 MB photo is shrunk and sent. After a reload the lines remain but the image is gone, with a note saying so. |

### 3.2 Daily care
| ID | Requirement | Acceptance test |
|---|---|---|
| FR-10 | `TodaySchedule` lists today's active medications grouped by slot (morning, noon, evening, bedtime), using the times in the settings. | It matches the store for today's date. |
| FR-11 | Tapping a dose cycles it through pending → taken → skipped (with an optional reason) → pending. Each change saves to `doseLog` immediately. | After a reload the status is unchanged. |
| FR-12 | `RefillAlert` lists medications where `daysLeft ≤ withinDays`, with `withinDays` defaulting to `settings.refillLeadDays`. `daysLeft = supplyDays − daysSince(lastFilledOn)`. | The seed data gives exactly one alert (lisinopril, 3 days left). |
| FR-13 | **Ordered** sets `refillStatus = ordered`. **Picked up** sets `lastFilledOn = today` and `refillStatus = none`, and offers **Undo**, which restores the previous values. An ordered refill is never described as "fine". | The alert disappears after Picked up, and Undo brings it back. |

### 3.3 Settings from a typed request
| ID | Requirement | Acceptance test |
|---|---|---|
| FR-20 | For a typed settings change, the model shows `CareSettings` with only the **proposed** values. The component shows current → proposed for each one. | "He wakes at 9 now, move his morning pills" proposes `slots.morning = 09:00` in at least 4 of 5 runs. |
| FR-21 | Nothing changes until the user taps **Apply**. **Cancel** throws the proposal away. Proposed values are checked against the settings schema, and an invalid value shows an error and can't be applied. | `slots.morning = "25:00"` is rejected. |

### 3.4 Visit brief
| ID | Requirement | Acceptance test |
|---|---|---|
| FR-30 | `VisitBrief` shows the title of the visit, changes since the last applied discharge (from the change log), missed or skipped doses in the last 7 days (from `doseLog`), and the `questions` the model passes in (taken from what the caregiver said). The "taken" figure counts, for each past day, only the medicines that day had. Before any discharge is applied it says "Nothing to brief yet." | The figures match the store. |
| FR-31 | **Copy** puts the brief on the clipboard as plain text. **Print** calls `window.print()` with a print stylesheet that shows only the brief, in black ink, on one A4 page. | The pasted text contains every section. |

### 3.5 Chat and persistence
| ID | Requirement | Acceptance test |
|---|---|---|
| FR-40 | Every chat request sends a compact `careContext` snapshot (patient, active medications as id + name, today's progress, the discharge status, refills due). The server sends it to the model as a second system message, marked as data and not instructions. It never appends it to the cloud system prompt, which is a JSON payload [V] (see API_CONTRACT §2.1). | The context stays under 8 KB with the seed data. |
| FR-41 | The care data persists in `localStorage` under the key `careloop:v1`. The chat threads persist in OpenUI Cloud storage, as in the starter app [V]. | US-7 passes after closing and reopening the browser. |
| FR-42 | On first run the store loads the seed data ("Dad", 5 medications, 3 days of history). A **Reset demo data** item in the ☰ menu restores it, after asking for confirmation. | Reset restores the seed exactly, and Cancel changes nothing. |
| FR-43 | The starter prompts are replaced with 3 demo prompts: "Discharge papers", "Morning pills to 9" and "Prep for Dr. Lee" (desktop Home). Today's schedule needs no starter, since Home already shows it. The app name and logo become Porchlight. | Visible on the Home screen. |
| FR-45 | **Deployment (D9):** the app runs on Railway at a public URL. Each browser gets an anonymous visitor ID in an `httpOnly` cookie. That ID scopes its OpenUI Cloud threads in place of the shared `demo-user`, so visitors never see each other's history. | Two browsers show separate histories and separate care data. |
| FR-44 | **App shell (D10):** opening the app shows a **home view** built straight from the store, with no model call: today's doses by slot, this week's figure, refills and the next visit. An **Ask Porchlight** bar is always on screen. Each answer is drawn full width in the main area, with no chat bubbles. Past questions are listed in **History** (a bottom sheet on mobile, a side panel on desktop), and **Today** goes back to the home view. An answer opened from History never offers a live Apply. | A cold start makes 0 Gateway calls. A question replaces the main view, and Home brings the home view back. |

## 4. Non-functional requirements
| ID | Area | Requirement |
|---|---|---|
| NFR-1 | **Safety** | The model's system rules ban dosing, interaction and clinical advice. When asked, the model says to ask a pharmacist or doctor and still shows the relevant screen. A permanent footer reads "Porchlight organises information. It is not medical advice." |
| NFR-2 | **Safety** | Medication names, doses and instructions shown on screen come only from the store (seed data, or lines the user confirmed). Components never show a medication string passed in by the model, except in the extraction draft, which must be confirmed. |
| NFR-3 | **Privacy** | No care data is saved on our server. The care context and photos travel only through the request to the Gateway. The README says so, and says to use sample data in demos. |
| NFR-4 | **Security** | `THESYS_API_KEY` stays on the server [V, AGENTS.md]. Request bodies are validated with zod, with size limits (see the API contract). Text the user wrote never goes into `additionalRules` or `examples` [V]. |
| NFR-5 | **Reliability** | Each demo prompt shows the right component in at least 4 of 5 runs (CP3). Gateway errors show their `message` as given [V, AGENTS.md]. |
| NFR-6 | **Performance** | The first token streams within 3 s on the free model [A]. Extraction finishes within 15 s for text and 25 s for a photo [A], with a loading state the whole time. |
| NFR-7 | **Accessibility** | All controls work with the keyboard, tap targets are at least 44 px, status is never shown by colour alone (each status also has a word), and contrast meets WCAG AA in light and dark mode. |
| NFR-8 | **Responsive** | Usable at 375 px and 1280 px wide. |
| NFR-9 | **Cost** | Under 3,000 Gateway calls a month [V]: at most 1 extraction call per submit, and `stopWhen` stays at 5 or fewer steps. |
| NFR-11 | **Abuse and cost on the public link** | Rate limits per visitor ID: 30 `/api/chat` calls and 10 `/api/discharge/extract` calls a day, plus an app-wide cap of 100 and 30 a day (Dec 14), kept in memory, which is fine for a single Railway instance. An env var `DEMO_LOCKED=1` turns off model calls and shows "Demo paused". The README tells people to use sample data only. |
| NFR-10 | **Compatibility** | Props are only ever added at the end of a component's prop list, and new ones are optional, so saved threads still render [V, the docs' best practices]. |

## 5. Data requirements (summary; the full schemas are in the API contract)
- `CareState { version, patient, meds[], doseLog[], discharges[], changeLog[], settings, followUp? }`. `followUp` (doctor, specialty, date) drives the Home "Next visit" card and the brief's date.
- `Med`: the name, strength and instructions exactly as written; which slots it's taken in; `supplyDays`; `lastFilledOn`; `refillStatus`; `active`; and where it came from.
- `Discharge`: a list of `ExtractedLine` (each with its diff label, the user's decision, and whether it was legible) and a status of `draft` or `applied`.
- **Seed data** in `src/lib/care/seed.ts`. It is invented, and labelled "sample data" in the UI.

## 6. Interface requirements (what each answer should show)
| The user asks… | The right screen |
|---|---|
| About the discharge, hospital or a new prescription sheet | `DischargeReview` |
| About today, doses, or "what now" | `TodaySchedule` |
| About running out, the pharmacy, or refills | `RefillAlert` |
| For a change to timing or reminders | `CareSettings` |
| About a doctor's visit, appointment or summary | `VisitBrief` |
| A general question (e.g. "what is lisinopril for?") | A short answer using the built-in components and a "ask the pharmacist" note. Never a dose. |

The model may combine one custom component with built-in text or cards in the same answer.

## 7. Constraints from the hackathon rules [V] (burnthechat.com)
| Rule | How Porchlight meets it |
|---|---|
| OpenUI must do real work | Every answer is OpenUI Lang rendered with our component library through the Gateway. |
| Each answer is the right screen | Section 6 maps each kind of question to a screen, and CP3 measures it. |
| Users tap and click, not just type | Every MVP component has clickable actions (FR-5, 6, 11, 13, 21, 31). |
| Solves a real problem; people open it again tomorrow | The discharge-error evidence, and the daily schedule plus saved data (US-7). |
| A demo video of about a minute, and a repo link | See the demo in PLAN.md. The repo is public with a README. |
| Deployment optional | Deployed on Railway as a bonus link (D9). The video stays the actual entry. |
| Public post tagging @openuidev | Dec 20, after submitting. |
| Changing the repo or video means a new post and review | Submit once, with the final video. |
| AI coding tools are allowed | Allowed. No fake commit history. |

## 8. Out of scope / will not claim
Notifications and reminders that fire on their own, syncing with family, pharmacy or EHR connections, OCR accuracy figures, HIPAA compliance, and any clinical decision support. The demo and README won't claim any of these.
