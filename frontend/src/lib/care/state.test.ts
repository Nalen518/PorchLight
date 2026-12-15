import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCareContext, daysLeft, refillsDue, todayProgress } from "./context.ts";
import { addDays } from "./dates.ts";
import { ILLEGIBLE_EXTRACT, SAMPLE_EXTRACT } from "./fixtures.ts";
import { seed } from "./seed.ts";
import * as T from "./state.ts";
import { CareState } from "./types.ts";

const today = "2026-12-12";
const now = "2026-12-12T09:00:00.000Z";
const byName = (s: CareState, name: string) => s.meds.find((m) => m.name === name);

test("seed parses against the schema", () => {
  assert.doesNotThrow(() => CareState.parse(seed(today)));
});

test("seed gives exactly one refill alert: lisinopril, 3 days (FR-12)", () => {
  const s = seed(today);
  assert.deepEqual(refillsDue(s.meds, today, s.settings.refillLeadDays), [{ medId: "lisinopril", daysLeft: 3 }]);
});

test("seed stays right on a later day and across a month end", () => {
  const later = "2027-01-01";
  const s = seed(later);
  assert.equal(daysLeft(byName(s, "Lisinopril")!, later), 3);
  assert.equal(daysLeft(byName(s, "Lisinopril")!, addDays(later, 1)), 2);
});

test("care context for the seed is under 8 KB", () => {
  assert.doesNotThrow(() => buildCareContext(seed(today), today));
});

test("dose cycle saves, reason only on skipped, pending removes", () => {
  let s = seed(today);
  s = T.setDoseStatus(s, "lisinopril", today, "morning", "skipped", now, "  felt dizzy ");
  assert.equal(s.doseLog.at(-1)?.reason, "felt dizzy");
  s = T.setDoseStatus(s, "lisinopril", today, "morning", "pending", now);
  assert.deepEqual(todayProgress(s, today), { taken: 0, skipped: 0, pending: 6 });
  assert.throws(() => T.setDoseStatus(s, "lisinopril", today, "bedtime", "taken", now));
});

function reviewed() {
  let s = T.createDischargeDraft(seed(today), "text", "sheet", SAMPLE_EXTRACT, "d1", now);
  const line = (name: string) => s.discharges[0].lines.find((l) => l.name === name)!.id;
  assert.throws(() => T.applyDischarge(s, "d1", today, now), /Decide every line/);
  assert.throws(() => T.decideLine(s, "d1", line("Furosemide"), "confirmed"), /isn't allowed/);
  s = T.decideLine(s, "d1", line("Furosemide"), "confirmed", { name: "Furosemide", strengthText: "20 mg", instructionsText: "every morning", slots: ["morning"] });
  s = T.decideLine(s, "d1", line("Lisinopril"), "confirmed");
  s = T.decideLine(s, "d1", line("Ibuprofen"), "confirmed");
  s = T.decideLine(s, "d1", line("Omeprazole"), "keep");
  s = T.decideLine(s, "d1", line("Aspirin"), "stop");
  return s;
}

test("Apply follows each decision and logs one entry per line (FR-6)", () => {
  const s = T.applyDischarge(reviewed(), "d1", today, now);
  assert.equal(s.discharges[0].status, "applied");
  assert.equal(s.changeLog.length, 7);
  assert.equal(byName(s, "Furosemide")?.active, true);
  assert.equal(byName(s, "Furosemide")?.supplyDays, null);
  assert.equal(byName(s, "Lisinopril")?.strengthText, "10 mg");
  assert.equal(byName(s, "Aspirin")?.active, false);
  assert.deepEqual(byName(s, "Omeprazole")?.slots, ["morning"]); // kept as Dad takes it
  assert.equal(s.meds.length, 6); // ibuprofen wasn't on the list, so nothing to stop
  assert.throws(() => T.applyDischarge(s, "d1", today, now));
  assert.doesNotThrow(() => CareState.parse(s));
});

test("Undo sets a line back to pending", () => {
  let s = reviewed();
  const id = s.discharges[0].lines.find((l) => l.name === "Aspirin")!.id;
  s = T.decideLine(s, "d1", id, "pending");
  assert.throws(() => T.applyDischarge(s, "d1", today, now), /Decide every line/);
});

test("Edit clears a timing check and lets the line be confirmed", () => {
  let s = T.createDischargeDraft(seed(today), "text", null, SAMPLE_EXTRACT, "d1", now);
  const id = s.discharges[0].lines.find((l) => l.name === "Omeprazole")!.id;
  s = T.decideLine(s, "d1", id, "confirmed", { name: "Omeprazole", strengthText: "20 mg", instructionsText: "evening", slots: ["evening"] });
  assert.equal(s.discharges[0].lines.find((l) => l.id === id)?.check, undefined);
});

test("an edit that leaves an unreadable field empty keeps the line edit-only", () => {
  let s = T.createDischargeDraft(seed(today), "photo", null, ILLEGIBLE_EXTRACT, "d1", now);
  const id = s.discharges[0].lines.find((l) => l.name === "Atorvastatin")!.id;
  assert.throws(() => T.decideLine(s, "d1", id, "confirmed", { name: "Atorvastatin", strengthText: null, instructionsText: "bedtime", slots: ["bedtime"] }), /isn't allowed/);
  s = T.decideLine(s, "d1", id, "confirmed", { name: "Atorvastatin", strengthText: "40 mg", instructionsText: "bedtime", slots: ["bedtime"] });
  assert.equal(s.discharges[0].lines.find((l) => l.id === id)?.decision, "confirmed");
});

test("a name-only edit doesn't clear a timing conflict", () => {
  const s = T.createDischargeDraft(seed(today), "text", null, SAMPLE_EXTRACT, "d1", now);
  const id = s.discharges[0].lines.find((l) => l.name === "Omeprazole")!.id;
  assert.throws(() => T.decideLine(s, "d1", id, "confirmed", { name: "Omeprazole", strengthText: "20 mg", instructionsText: "evening", slots: ["morning"] }), /isn't allowed/);
});

test("no confirmed take line can have zero slots", () => {
  const s = T.createDischargeDraft(seed(today), "text", null, SAMPLE_EXTRACT, "d1", now);
  const id = s.discharges[0].lines.find((l) => l.name === "Lisinopril")!.id;
  assert.throws(() => T.decideLine(s, "d1", id, "confirmed", { name: "Lisinopril", strengthText: "10 mg", instructionsText: "daily", slots: [] }), /isn't allowed/);
});

test("edited names are capped so the chat context can't break", () => {
  const s = T.createDischargeDraft(seed(today), "text", null, SAMPLE_EXTRACT, "d1", now);
  const id = s.discharges[0].lines.find((l) => l.name === "Furosemide")!.id;
  assert.throws(() => T.decideLine(s, "d1", id, "confirmed", { name: "x".repeat(81), strengthText: null, instructionsText: null, slots: ["morning"] }), /80/);
});

test("Keep on a timing line leaves Dad's medicine exactly as it is, dose included", () => {
  const res = { ...SAMPLE_EXTRACT, takeMeds: [{ name: "Lisinopril", strengthText: "10 mg", instructionsText: "every evening", legible: true, sourceQuote: "Lisinopril 10 mg every evening" }] };
  let s = T.createDischargeDraft(seed(today), "text", null, res, "d1", now);
  for (const l of s.discharges[0].lines) {
    if (l.decision === "pending") s = T.decideLine(s, "d1", l.id, l.check === "timing" || l.label === "NOT_MENTIONED" ? "keep" : "rejected");
  }
  const before = byName(seed(today), "Lisinopril");
  const after = byName(T.applyDischarge(s, "d1", today, now), "Lisinopril");
  assert.equal(s.discharges[0].lines.find((l) => l.name === "Lisinopril")?.check, "timing");
  assert.deepEqual(after, before);
});

test("saved state survives a JSON round trip after Apply and pick-up", () => {
  let s = T.applyDischarge(reviewed(), "d1", today, now);
  s = T.markRefill(T.markRefill(s, "lisinopril", "ordered", today), "lisinopril", "pickedUp", today);
  assert.deepEqual(CareState.parse(JSON.parse(JSON.stringify(s))), JSON.parse(JSON.stringify(s)));
});

test("refill: ordered, then picked up resets the supply (FR-13)", () => {
  let s = T.markRefill(seed(today), "lisinopril", "ordered", today);
  assert.equal(byName(s, "Lisinopril")?.orderedOn, today);
  s = T.markRefill(s, "lisinopril", "pickedUp", today);
  assert.equal(byName(s, "Lisinopril")?.refillStatus, "none");
  assert.equal(byName(s, "Lisinopril")?.orderedOn, undefined);
  assert.deepEqual(refillsDue(s.meds, today, 3), []);
});

test("settings reject 25:00 and keep other slots (FR-21)", () => {
  assert.throws(() => T.applySettings(seed(today), { slots: { morning: "25:00" } }));
  const s = T.applySettings(seed(today), { slots: { morning: "09:00" } });
  assert.deepEqual(s.settings.slots, { morning: "09:00", noon: "12:00", evening: "18:00", bedtime: "21:00" });
});
