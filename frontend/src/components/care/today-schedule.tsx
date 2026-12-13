"use client";

import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod";
import { isoDate, SLOTS, useCareStore, type DoseStatus, type Slot } from "../../lib/care/store";

const NEXT: Record<DoseStatus, DoseStatus> = { pending: "taken", taken: "skipped", skipped: "pending" };
const LABEL: Record<DoseStatus, string> = { pending: "To do", taken: "Taken", skipped: "Skipped" };
const SLOT_LABEL: Record<Slot, string> = { morning: "Morning", noon: "Noon", evening: "Evening", bedtime: "Bedtime" };

function TodayScheduleView({ date, focusSlot }: { date?: string; focusSlot?: Slot }) {
  const day = date ?? isoDate();
  const { meds, doseLog, settings, patient, setDoseStatus } = useCareStore();
  const active = meds.filter((m) => m.active);
  const statusOf = (medId: string, slot: Slot): DoseStatus =>
    doseLog.find((d) => d.medId === medId && d.date === day && d.slot === slot)?.status ?? "pending";

  const rows = SLOTS.flatMap((slot) => active.filter((m) => m.slots.includes(slot)).map((m) => ({ slot, m })));
  const taken = rows.filter(({ slot, m }) => statusOf(m.id, slot) === "taken").length;

  if (!active.length) {
    return <section className="cl-card">No active medications. Review a discharge sheet to start.</section>;
  }

  return (
    <section className="cl-card" aria-label={`${patient.name}'s medications for ${day}`}>
      <header className="cl-head">
        <h2>Today · {patient.name}</h2>
        <span>
          {taken} of {rows.length} taken
        </span>
      </header>
      <progress max={rows.length} value={taken} aria-label="Doses taken" />
      {SLOTS.map((slot) => {
        const inSlot = rows.filter((r) => r.slot === slot);
        if (!inSlot.length) return null;
        return (
          <div key={slot} className={slot === focusSlot ? "cl-ts-slot cl-focus" : "cl-ts-slot"}>
            <h3>
              {SLOT_LABEL[slot]} · {settings.slots[slot]}
            </h3>
            {inSlot.map(({ m }) => {
              const st = statusOf(m.id, slot);
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`cl-row cl-${st}`}
                  onClick={() => setDoseStatus(m.id, day, slot, NEXT[st])}
                >
                  <span className="cl-chip">{LABEL[st]}</span>
                  <span>
                    <strong>{m.name}</strong> {m.strengthText ?? "? check"} · {m.instructionsText}
                  </span>
                </button>
              );
            })}
          </div>
        );
      })}
    </section>
  );
}

export const TodaySchedule = defineComponent({
  name: "TodaySchedule",
  description:
    "Today's medication checklist for the patient, grouped by time of day, with tap-to-mark taken. " +
    "Use when the caregiver asks what is due today, what was taken, or about today's doses. " +
    "Reads medication data itself: never pass medication names or doses.",
  props: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    focusSlot: z.enum(["morning", "noon", "evening", "bedtime"]).optional(),
  }),
  component: ({ props }) => <TodayScheduleView date={props.date} focusSlot={props.focusSlot} />,
});
