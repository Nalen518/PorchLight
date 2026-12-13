// Pure state transitions behind the store actions (API_CONTRACT §4). Each validates its input and
// throws on a bad call, so a UI bug can't write bad care data.
import { allowedDecisions, computeDiff, hasTimingConflict, nameKey } from "./diff.ts";
import {
  ExtractResponse,
  Settings,
  type CareState,
  type ChangeEntry,
  type Decision,
  type DoseStatus,
  type ExtractedLine,
  type Med,
  type Slot,
} from "./types.ts";

export function setDoseStatus(
  s: CareState,
  medId: string,
  date: string,
  slot: Slot,
  status: DoseStatus,
  now: string,
  reason?: string,
): CareState {
  const med = s.meds.find((m) => m.id === medId);
  if (!med || !med.slots.includes(slot)) throw new Error(`No ${slot} dose for ${medId}`);
  const rest = s.doseLog.filter((d) => !(d.medId === medId && d.date === date && d.slot === slot));
  if (status === "pending") return { ...s, doseLog: rest };
  const entry = { medId, date, slot, status, at: now, ...(status === "skipped" && reason?.trim() ? { reason: reason.trim().slice(0, 140) } : {}) };
  return { ...s, doseLog: [...rest, entry] };
}

export function createDischargeDraft(
  s: CareState,
  source: "text" | "photo",
  sourceText: string | null,
  res: ExtractResponse,
  id: string,
  now: string,
): CareState {
  const parsed = ExtractResponse.parse(res);
  const draft = { id, createdAt: now, source, sourceText, lines: computeDiff(s.meds, parsed), warnings: parsed.warnings, status: "draft" as const };
  return { ...s, discharges: [...s.discharges, draft] };
}

export type LineEdits = { name: string; strengthText: string | null; instructionsText: string | null; slots: Slot[] };

export function decideLine(s: CareState, dischargeId: string, lineId: string, decision: Decision, edits?: LineEdits): CareState {
  const d = s.discharges.find((x) => x.id === dischargeId);
  if (!d || d.status !== "draft") throw new Error("That review can't be changed any more");
  const line = d.lines.find((l) => l.id === lineId);
  if (!line) throw new Error(`Unknown line ${lineId}`);

  let next: ExtractedLine = line;
  if (edits) {
    const name = edits.name.trim();
    if (!name) throw new Error("A medicine needs a name");
    if (name.length > 80) throw new Error("Keep the name under 80 characters");
    const strengthText = edits.strengthText?.trim() || null;
    const instructionsText = edits.instructionsText?.trim() || null;
    next = { ...line, name, strengthText, instructionsText, slots: [...edits.slots] };
    // Re-run the checks on the edited values: an edit only clears a check it actually fixes.
    const med = s.meds.find((m) => m.id === line.matchedMedId);
    const stillIllegible = line.check === "illegible" && ((line.strengthText === null && !strengthText) || (line.instructionsText === null && !instructionsText));
    const stillTiming = line.check === "timing" && !!med && hasTimingConflict(instructionsText, next.slots);
    next = { ...next, legible: !stillIllegible, check: stillIllegible ? "illegible" : stillTiming ? "timing" : undefined };
  }
  if (decision !== "pending" && !allowedDecisions(next).includes(decision)) {
    throw new Error(`"${decision}" isn't allowed on this line yet`);
  }
  next = { ...next, decision };
  const discharges = s.discharges.map((x) => (x.id === dischargeId ? { ...x, lines: x.lines.map((l) => (l.id === lineId ? next : l)) } : x));
  return { ...s, discharges };
}

const TAKE_LABELS = new Set(["NEW", "CHANGED", "SAME"]);

export function applyDischarge(s: CareState, dischargeId: string, today: string, now: string): CareState {
  const d = s.discharges.find((x) => x.id === dischargeId);
  if (!d || d.status !== "draft") throw new Error("That review can't be applied");
  if (d.lines.some((l) => l.decision === "pending")) throw new Error("Decide every line before applying");

  let meds: Med[] = s.meds;
  const deactivate = (id?: string) => {
    meds = meds.map((m) => (m.id === id ? { ...m, active: false, stoppedOn: today } : m));
  };

  for (const l of d.lines) {
    if (l.decision === "stop" || (l.label === "STOPPED" && l.decision === "confirmed")) {
      deactivate(l.matchedMedId); // unmatched STOPPED (not on Dad's list): log only
    } else if (TAKE_LABELS.has(l.label) && l.decision === "confirmed") {
      if (!l.name) throw new Error("A confirmed line has no name");
      const fields = { strengthText: l.strengthText, instructionsText: l.instructionsText, slots: l.slots };
      if (l.matchedMedId) {
        meds = meds.map((m) => (m.id === l.matchedMedId ? { ...m, ...fields } : m));
      } else {
        meds = [
          ...meds,
          { id: `${nameKey(l.name)}-${dischargeId.slice(0, 8)}-${l.id}`, name: l.name, ...fields, supplyDays: null, lastFilledOn: null, refillStatus: "none", active: true, source: "discharge", startedOn: today },
        ];
      }
    }
    // "keep" and "rejected" change nothing.
  }

  const changeLog: ChangeEntry[] = d.lines.map((l) => ({ at: now, dischargeId, medName: l.name ?? "(unreadable)", label: l.label, decision: l.decision }));
  return {
    ...s,
    meds,
    patient: { ...s.patient, homeSince: s.patient.homeSince ?? today },
    discharges: s.discharges.map((x) => (x.id === dischargeId ? { ...x, status: "applied" as const } : x)),
    changeLog: [...s.changeLog, ...changeLog],
  };
}

export function markRefill(s: CareState, medId: string, kind: "ordered" | "pickedUp", today: string): CareState {
  if (!s.meds.some((m) => m.id === medId)) throw new Error(`Unknown medicine ${medId}`);
  return {
    ...s,
    meds: s.meds.map((m) => {
      if (m.id !== medId) return m;
      if (kind === "ordered") return { ...m, refillStatus: "ordered", orderedOn: today };
      return { ...m, refillStatus: "none", lastFilledOn: today, orderedOn: undefined };
    }),
  };
}

/** Undo for Picked up: puts back the refill fields the medicine had before. */
export function undoRefill(s: CareState, prev: Pick<Med, "id" | "lastFilledOn" | "refillStatus" | "orderedOn">): CareState {
  if (!s.meds.some((m) => m.id === prev.id)) throw new Error(`Unknown medicine ${prev.id}`);
  return { ...s, meds: s.meds.map((m) => (m.id === prev.id ? { ...m, lastFilledOn: prev.lastFilledOn, refillStatus: prev.refillStatus, orderedOn: prev.orderedOn } : m)) };
}

/** FR-21: throws a ZodError for an invalid value such as "25:00". */
export function applySettings(s: CareState, patch: { refillLeadDays?: number; slots?: Partial<Settings["slots"]> }): CareState {
  const settings = Settings.parse({ ...s.settings, ...patch, slots: { ...s.settings.slots, ...patch.slots } });
  return { ...s, settings };
}
