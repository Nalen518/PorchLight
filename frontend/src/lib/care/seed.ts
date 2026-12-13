// Invented sample data ("Dad"), matching the Figma v3 screens. Dates are relative to `today`
// so "3 days left" stays true on any day (API_CONTRACT §6).
import { addDays } from "./dates.ts";
import type { CareState, DoseEntry, Med, Settings, Slot } from "./types.ts";

export const DEFAULT_SETTINGS: Settings = {
  refillLeadDays: 3,
  slots: { morning: "08:00", noon: "12:00", evening: "18:00", bedtime: "21:00" },
};

type SeedMed = Pick<Med, "id" | "name" | "strengthText" | "instructionsText" | "slots" | "form" | "supplyDays"> & {
  daysLeft: number;
  ordered?: boolean;
};

const SEED_MEDS: SeedMed[] = [
  { id: "metformin", name: "Metformin", strengthText: "500 mg", instructionsText: "twice daily", slots: ["morning", "evening"], form: "tablet", supplyDays: 30, daysLeft: 9, ordered: true },
  { id: "lisinopril", name: "Lisinopril", strengthText: "5 mg", instructionsText: "daily", slots: ["morning"], form: "oval", supplyDays: 30, daysLeft: 3 },
  { id: "aspirin", name: "Aspirin", strengthText: "81 mg", instructionsText: "daily at lunch", slots: ["noon"], form: "oval", supplyDays: 90, daysLeft: 80 },
  { id: "omeprazole", name: "Omeprazole", strengthText: "20 mg", instructionsText: "with breakfast", slots: ["morning"], form: "capsule", supplyDays: 30, daysLeft: 25 },
  { id: "atorvastatin", name: "Atorvastatin", strengthText: "40 mg", instructionsText: "bedtime", slots: ["bedtime"], form: "oval", supplyDays: 30, daysLeft: 19 },
];

// Doses missed in the 3 days of history; everything else was taken.
const SKIPS: { medId: string; daysAgo: number; slot: Slot; reason: string }[] = [
  { medId: "metformin", daysAgo: 3, slot: "evening", reason: "felt sick" },
  { medId: "aspirin", daysAgo: 1, slot: "noon", reason: "held, asking pharmacist" },
];

export function seed(today: string): CareState {
  const meds: Med[] = SEED_MEDS.map(({ daysLeft, ordered, ...m }) => ({
    ...m,
    lastFilledOn: addDays(today, -((m.supplyDays ?? 0) - daysLeft)),
    refillStatus: ordered ? "ordered" : "none",
    ...(ordered ? { orderedOn: addDays(today, -2) } : {}),
    active: true,
    source: "seed",
    startedOn: addDays(today, -60),
  }));

  const doseLog: DoseEntry[] = [];
  for (const daysAgo of [3, 2, 1]) {
    const date = addDays(today, -daysAgo);
    for (const m of meds) {
      for (const slot of m.slots) {
        const skip = SKIPS.find((s) => s.medId === m.id && s.daysAgo === daysAgo && s.slot === slot);
        const at = `${date}T${DEFAULT_SETTINGS.slots[slot]}:00`;
        doseLog.push(skip ? { medId: m.id, date, slot, status: "skipped", reason: skip.reason, at } : { medId: m.id, date, slot, status: "taken", at });
      }
    }
  }

  return {
    version: 1,
    patient: { name: "Dad", homeSince: addDays(today, -3) },
    meds,
    doseLog,
    discharges: [],
    changeLog: [],
    settings: DEFAULT_SETTINGS,
    followUp: { doctor: "Dr. Lee", specialty: "cardiology", date: addDays(today, 6) },
  };
}
