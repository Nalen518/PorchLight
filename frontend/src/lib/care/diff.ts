// computeDiff (API_CONTRACT §5): pure, so the diff is decided by our code, never by the model.
import type { ExtractResponse, ExtractedLine, ExtractedMed, Med, Slot } from "./types.ts";

/** lowercase → trim → drop text in brackets → first word. "Lipitor (atorvastatin)" → "lipitor". */
export const nameKey = (name: string | null) =>
  (name ?? "").toLowerCase().trim().replace(/\(.*?\)|\[.*?\]/g, " ").trim().split(/\s+/)[0] ?? "";

const norm = (s: string | null) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

// shortcut: English keywords only; "q12h" or "twice daily" mention no time and are never flagged.
const SLOT_WORDS: [Slot, RegExp][] = [
  ["morning", /\b(morning|mornings|breakfast)\b/i],
  ["noon", /\b(noon|midday|lunch)\b/i],
  ["evening", /\b(evening|evenings|dinner|supper)\b/i],
  ["bedtime", /\b(bedtime|night|nightly)\b/i],
];

/** Slots the text names. Used only to FLAG a mismatch; never to set a med's slots. */
export function slotsNamedIn(text: string | null): Slot[] {
  return SLOT_WORDS.filter(([, re]) => re.test(text ?? "")).map(([slot]) => slot);
}

/** True when the sheet names times and they differ from the slots the med is given at now. */
export function hasTimingConflict(text: string | null, current: Slot[]): boolean {
  const named = slotsNamedIn(text);
  if (!named.length) return false;
  return named.length !== current.length || named.some((s) => !current.includes(s));
}

export function computeDiff(current: Med[], res: ExtractResponse): ExtractedLine[] {
  const active = current.filter((m) => m.active);
  const byKey = new Map(active.map((m) => [nameKey(m.name), m]));
  const mentioned = new Set<string>();
  const lines: ExtractedLine[] = [];
  const add = (line: Omit<ExtractedLine, "id">) => lines.push({ ...line, id: `line-${lines.length + 1}` });

  for (const x of res.takeMeds) {
    const match = x.name ? byKey.get(nameKey(x.name)) : undefined;
    if (match) mentioned.add(match.id);
    const label = !match
      ? "NEW"
      : norm(x.strengthText) === norm(match.strengthText) && norm(x.instructionsText) === norm(match.instructionsText)
        ? "SAME"
        : "CHANGED";
    const check = !x.legible
      ? "illegible"
      : match && hasTimingConflict(x.instructionsText, match.slots)
        ? "timing"
        : undefined;
    add({
      ...x,
      label,
      matchedMedId: match?.id,
      check,
      // SAME needs no decision unless it carries a check.
      decision: label === "SAME" && !check ? "confirmed" : "pending",
      slots: match ? [...match.slots] : [], // NEW starts empty: the caregiver picks
    });
  }

  for (const x of res.stopMeds) {
    const match = x.name ? byKey.get(nameKey(x.name)) : undefined;
    if (match) mentioned.add(match.id);
    add({
      ...x,
      label: "STOPPED",
      matchedMedId: match?.id,
      check: x.legible ? undefined : "illegible",
      decision: "pending",
      slots: match ? [...match.slots] : [],
    });
  }

  for (const m of active) {
    if (mentioned.has(m.id)) continue;
    const fromList: ExtractedMed = {
      name: m.name,
      strengthText: m.strengthText,
      instructionsText: m.instructionsText,
      legible: true,
      sourceQuote: "",
    };
    add({ ...fromList, label: "NOT_MENTIONED", matchedMedId: m.id, decision: "pending", slots: [...m.slots] });
  }

  return lines;
}

/** Which decisions a line allows (FR-5). The UI shows only these; the store rejects the rest. */
export function allowedDecisions(line: ExtractedLine): ExtractedLine["decision"][] {
  if (line.check === "illegible") return ["rejected"]; // fix it with Edit first, which clears the check
  if (line.check === "timing" || line.label === "NOT_MENTIONED") return ["keep", "stop"];
  // Every medicine taken from now on needs at least one slot, or it would vanish from the schedule.
  if (line.label !== "STOPPED" && !line.slots.length) return ["rejected"];
  return ["confirmed", "rejected"];
}

export const isDecided = (line: ExtractedLine) => line.decision !== "pending";
