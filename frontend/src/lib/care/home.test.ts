import assert from "node:assert/strict";
import { test } from "node:test";
import { homeView } from "./home.ts";
import { seed } from "./seed.ts";
import * as T from "./state.ts";

const today = "2026-12-12";
const now = "2026-12-12T08:05:00.000Z";

test("cold-start seed: figures come from the store, not the Figma mock", () => {
  const v = homeView(seed(today), today);
  assert.equal(v.dayNumber, 4);
  assert.equal(v.dateLabel, "Sat 12 Dec");
  assert.deepEqual([v.taken, v.total], [0, 6]);
  assert.equal(v.current, "morning");
  assert.deepEqual(v.next.map((d) => d.med.name), ["Metformin", "Lisinopril", "Omeprazole"]);
  assert.deepEqual(v.week, { due: 18, taken: 16, missed: 2, days: 3 });
  assert.deepEqual(v.due.map((r) => [r.med.name, r.left]), [["Lisinopril", 3]]);
  assert.equal(v.refills[0].runsOutOn, "2026-12-15");
});

test("finishing a slot moves 'current' on; finishing the day leaves no next dose", () => {
  let s = seed(today);
  for (const id of ["metformin", "lisinopril", "omeprazole"]) s = T.setDoseStatus(s, id, today, "morning", "taken", now);
  let v = homeView(s, today);
  assert.equal(v.taken, 3);
  assert.equal(v.current, "noon");
  assert.deepEqual(v.slots.map((x) => x.state), ["done", "current", "later", "later"]);
  assert.equal(v.doses.find((d) => d.med.id === "metformin" && d.slot === "morning")?.at, now);

  for (const d of v.doses) if (d.status === "pending") s = T.setDoseStatus(s, d.med.id, today, d.slot, "skipped", now);
  v = homeView(s, today);
  assert.equal(v.current, null);
  assert.deepEqual(v.next, []);
  assert.ok(v.slots.every((x) => x.state === "done"));
});

test("an ordered refill is no longer 'due'", () => {
  const s = T.markRefill(seed(today), "lisinopril", "ordered", today);
  assert.deepEqual(homeView(s, today).due, []);
});

test("next visit: shown from followUp, hidden once past or when absent", () => {
  const s = seed(today);
  assert.deepEqual(homeView(s, today).visit, { doctor: "Dr. Lee", specialty: "cardiology", date: "2026-12-18", dateLabel: "Fri 18 Dec" });
  assert.equal(homeView(s, "2026-12-18").visit?.dateLabel, "Fri 18 Dec"); // the visit day itself still counts
  assert.equal(homeView(s, "2026-12-19").visit, null);
  assert.equal(homeView({ ...s, followUp: undefined }, today).visit, null); // data saved before followUp existed
});

test("this week's figure counts only the medicines each day actually had", () => {
  const s = seed(today);
  const added = { ...s.meds[0], id: "furosemide", name: "Furosemide", startedOn: today, source: "discharge" as const };
  const stopped = { ...s.meds.find((m) => m.id === "aspirin")!, active: false, stoppedOn: today };
  const v = homeView({ ...s, meds: [...s.meds.filter((m) => m.id !== "aspirin"), stopped, added] }, today);
  // The 3 past days had the seed's 6 doses each, whatever changed today.
  assert.deepEqual(v.week, { due: 18, taken: 16, missed: 2, days: 3 });
});
