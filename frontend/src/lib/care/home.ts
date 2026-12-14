// Home screen figures. Every number and status on Home is derived here from the store (rule 9).
import { daysLeft, doseStatus } from "./context.ts";
import { addDays, daysBetween } from "./dates.ts";
import { SLOTS, type CareState, type DoseStatus, type Med, type Slot } from "./types.ts";

export const SLOT_LABEL: Record<Slot, string> = { morning: "Morning", noon: "Noon", evening: "Evening", bedtime: "Bedtime" };

export type HomeDose = { med: Med; slot: Slot; time: string; status: DoseStatus; at?: string };
export type SlotState = "done" | "current" | "later";

const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });

export function homeView(s: CareState, today: string) {
  const active = s.meds.filter((m) => m.active);
  const doses: HomeDose[] = SLOTS.flatMap((slot) =>
    active
      .filter((m) => m.slots.includes(slot))
      .map((med) => {
        const entry = s.doseLog.find((d) => d.medId === med.id && d.date === today && d.slot === slot);
        return { med, slot, time: s.settings.slots[slot], status: doseStatus(s, med.id, today, slot), at: entry?.at };
      }),
  );

  const slots = SLOTS.filter((slot) => doses.some((d) => d.slot === slot));
  const current = slots.find((slot) => doses.some((d) => d.slot === slot && d.status === "pending")) ?? null;
  const slotState = (slot: Slot): SlotState =>
    current == null || SLOTS.indexOf(slot) < SLOTS.indexOf(current) ? "done" : slot === current ? "current" : "later";

  const taken = doses.filter((d) => d.status === "taken").length;

  const from = s.patient.homeSince && s.patient.homeSince > addDays(today, -7) ? s.patient.homeSince : addDays(today, -7);
  const days = Math.max(0, daysBetween(from, today));
  // Each past day counts the medicines it had: a discharge can add or stop some mid-week.
  // shortcut: uses each medicine's current slots; a changed time of day mid-week isn't replayed.
  const weekDue = Array.from({ length: days }, (_, i) => addDays(from, i)).reduce(
    (n, date) => n + s.meds.filter((m) => m.startedOn <= date && (!m.stoppedOn || date < m.stoppedOn)).reduce((k, m) => k + m.slots.length, 0),
    0,
  );
  const weekTaken = s.doseLog.filter((d) => d.status === "taken" && d.date >= from && d.date < today).length;

  const refills = active
    .map((m) => ({ med: m, left: daysLeft(m, today) }))
    .filter((r): r is { med: Med; left: number } => r.left != null)
    .sort((a, b) => a.left - b.left)
    .map((r) => ({ ...r, due: r.left <= s.settings.refillLeadDays, runsOutOn: addDays(today, r.left) }));
  const due = refills.filter((r) => r.due && r.med.refillStatus !== "ordered");

  return {
    dayNumber: s.patient.homeSince ? daysBetween(s.patient.homeSince, today) + 1 : null,
    dateLabel: fmt(today, { weekday: "short", day: "numeric", month: "short" }),
    taken,
    total: doses.length,
    doses,
    slots: slots.map((slot) => ({ slot, time: s.settings.slots[slot], state: slotState(slot) })),
    current,
    next: current ? doses.filter((d) => d.slot === current && d.status === "pending") : [],
    refills,
    due,
    week: { due: weekDue, taken: weekTaken, missed: Math.max(0, weekDue - weekTaken), days },
    // A visit that has already passed is no longer "next".
    visit: s.followUp && s.followUp.date >= today ? { ...s.followUp, dateLabel: fmt(s.followUp.date, { weekday: "short", day: "numeric", month: "short" }) } : null,
  };
}

export type HomeView = ReturnType<typeof homeView>;

export const weekdayOf = (iso: string) => fmt(iso, { weekday: "long" });
