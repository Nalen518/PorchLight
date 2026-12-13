import assert from "node:assert/strict";
import { test } from "node:test";
import { allowedDecisions, computeDiff, hasTimingConflict, nameKey } from "./diff.ts";
import { ILLEGIBLE_EXTRACT, SAMPLE_EXTRACT } from "./fixtures.ts";
import { seed } from "./seed.ts";

const meds = seed("2026-12-12").meds;
const byName = (lines: ReturnType<typeof computeDiff>, name: string) => lines.find((l) => l.name === name)!;

test("nameKey ignores case, spaces and the bracketed suffix", () => {
  assert.equal(nameKey("  LISINOPRIL  "), "lisinopril");
  assert.equal(nameKey("Atorvastatin (Lipitor) 40 mg"), "atorvastatin");
  assert.equal(nameKey(null), "");
});

test("Figma sample gives every label once, with the right lines", () => {
  const lines = computeDiff(meds, SAMPLE_EXTRACT);
  const labels = Object.fromEntries(lines.map((l) => [l.name, l.label]));
  assert.deepEqual(labels, {
    Metformin: "SAME",
    Furosemide: "NEW",
    Lisinopril: "CHANGED",
    Omeprazole: "CHANGED",
    Atorvastatin: "SAME",
    Ibuprofen: "STOPPED",
    Aspirin: "NOT_MENTIONED",
  });
});

test("SAME lines are confirmed automatically; the rest wait", () => {
  const lines = computeDiff(meds, SAMPLE_EXTRACT);
  assert.equal(byName(lines, "Metformin").decision, "confirmed");
  assert.equal(byName(lines, "Furosemide").decision, "pending");
});

test("NEW starts with no slots; CHANGED keeps the current slots to re-check", () => {
  const lines = computeDiff(meds, SAMPLE_EXTRACT);
  assert.deepEqual(byName(lines, "Furosemide").slots, []);
  assert.deepEqual(byName(lines, "Lisinopril").slots, ["morning"]);
  assert.deepEqual(allowedDecisions(byName(lines, "Furosemide")), ["rejected"]);
});

test("a stopped medicine that isn't on Dad's list has no match", () => {
  const ibu = byName(computeDiff(meds, SAMPLE_EXTRACT), "Ibuprofen");
  assert.equal(ibu.matchedMedId, undefined);
  assert.deepEqual(allowedDecisions(ibu), ["confirmed", "rejected"]);
});

test("timing conflict: sheet says evening, Dad takes it at breakfast", () => {
  const ome = byName(computeDiff(meds, SAMPLE_EXTRACT), "Omeprazole");
  assert.equal(ome.check, "timing");
  assert.deepEqual(allowedDecisions(ome), ["keep", "stop"]);
});

test("timing check: agreeing words and no words are not flagged", () => {
  assert.equal(hasTimingConflict("bedtime", ["bedtime"]), false);
  assert.equal(hasTimingConflict("with breakfast and dinner", ["morning", "evening"]), false);
  assert.equal(hasTimingConflict("twice daily", ["morning"]), false);
  assert.equal(hasTimingConflict(null, ["morning"]), false);
  assert.equal(hasTimingConflict("every morning", ["morning", "evening"]), true);
});

test("an unreadable line keeps its label and is edit-only", () => {
  const ator = byName(computeDiff(meds, ILLEGIBLE_EXTRACT), "Atorvastatin");
  assert.equal(ator.label, "CHANGED");
  assert.equal(ator.check, "illegible");
  assert.equal(ator.strengthText, null);
  assert.equal(ator.decision, "pending");
  assert.deepEqual(allowedDecisions(ator), ["rejected"]);
});

test("inactive medicines are never matched", () => {
  const stopped = meds.map((m) => (m.id === "aspirin" ? { ...m, active: false } : m));
  const lines = computeDiff(stopped, SAMPLE_EXTRACT);
  assert.equal(lines.some((l) => l.name === "Aspirin"), false);
});
