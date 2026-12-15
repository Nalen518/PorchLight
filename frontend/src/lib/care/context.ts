// Derived figures. Everything the UI or the model sees is computed from the store here.
import { daysBetween } from "./dates.ts";
import { CARE_CONTEXT_MAX_BYTES, CareContext, type CareState, type DoseStatus, type Med, type Slot } from "./types.ts";

/** FR-12: supplyDays − daysSince(lastFilledOn). null when supply is unknown (e.g. a med added from a discharge). */
export function daysLeft(med: Med, today: string): number | null {
  if (med.supplyDays == null || !med.lastFilledOn) return null;
  return med.supplyDays - daysBetween(med.lastFilledOn, today);
}

export function refillsDue(meds: Med[], today: string, withinDays: number) {
  return meds.flatMap((m) => {
    const left = m.active ? daysLeft(m, today) : null;
    return left != null && left <= withinDays ? [{ medId: m.id, daysLeft: left }] : [];
  });
}

export function doseStatus(s: Pick<CareState, "doseLog">, medId: string, date: string, slot: Slot): DoseStatus {
  return s.doseLog.find((d) => d.medId === medId && d.date === date && d.slot === slot)?.status ?? "pending";
}

export function todayProgress(s: Pick<CareState, "meds" | "doseLog">, today: string) {
  const counts = { taken: 0, skipped: 0, pending: 0 };
  for (const m of s.meds) if (m.active) for (const slot of m.slots) counts[doseStatus(s, m.id, today, slot)]++;
  return counts;
}

/** FR-40: compact snapshot sent with every chat request. Throws if it breaks the schema or 8 KB. */
export function buildCareContext(s: CareState, today: string): CareContext {
  const latest = s.discharges.at(-1);
  const ctx = CareContext.parse({
    today,
    patient: { name: s.patient.name },
    meds: s.meds.map(({ id, name, slots, active }) => ({ id, name, slots, active })),
    todayProgress: todayProgress(s, today),
    refillsDue: refillsDue(s.meds, today, s.settings.refillLeadDays),
    discharge: latest ? { id: latest.id, status: latest.status } : null,
    settings: s.settings,
  });
  const bytes = new TextEncoder().encode(JSON.stringify(ctx)).length;
  if (bytes > CARE_CONTEXT_MAX_BYTES) throw new Error(`careContext is ${bytes} bytes; limit is ${CARE_CONTEXT_MAX_BYTES}`);
  return ctx;
}
