"use client";

import { defineComponent, useIsStreaming, useTriggerAction } from "@openuidev/react-lang";
import { createContext, useContext, useState } from "react";
import { z } from "zod";

import { SLOT_LABEL } from "@/lib/care/home";
import { useCareStore } from "@/lib/care/store";
import { Settings, SLOTS, type Slot } from "@/lib/care/types";
import { LabelPill, Pill } from "@/components/shell/ui";
import "./discharge.css";
import "./settings.css";

/** True when the answer on screen was opened from History, not asked just now (contract §3.4). */
export const FromHistory = createContext(false);

type Props = {
  proposedRefillLeadDays?: number | null;
  proposedMorning?: string | null;
  proposedNoon?: string | null;
  proposedEvening?: string | null;
  proposedBedtime?: string | null;
  reason?: string | null;
};
type Change = { key: Slot | "refillLeadDays"; label: string; cur: string; next: string };

const PROP: Record<Slot, keyof Props> = { morning: "proposedMorning", noon: "proposedNoon", evening: "proposedEvening", bedtime: "proposedBedtime" };
const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

// FR-20/FR-21: the model only proposes; nothing changes until Apply, and every value is checked against Settings.
function CareSettingsView(p: Props) {
  const s = useCareStore();
  const streaming = useIsStreaming();
  const fromHistory = useContext(FromHistory);
  const triggerAction = useTriggerAction();
  const [done, setDone] = useState<"applied" | "cancelled" | null>(null);
  const [applied, setApplied] = useState({ title: "", text: "" }); // fixed at Apply: afterwards the values match and nothing differs
  const [err, setErr] = useState<string>();

  const proposedSlots = SLOTS.filter((k) => p[PROP[k]] != null);
  const patch = {
    ...(p.proposedRefillLeadDays != null && { refillLeadDays: p.proposedRefillLeadDays }),
    slots: Object.fromEntries(proposedSlots.map((k) => [k, p[PROP[k]] as string])) as Partial<Settings["slots"]>,
  };
  const proposed: Change[] = [
    ...proposedSlots.map((k) => ({ key: k, label: SLOT_LABEL[k], cur: s.settings.slots[k], next: patch.slots[k]! })),
    ...(patch.refillLeadDays != null ? [{ key: "refillLeadDays" as const, label: "Refill warning", cur: days(s.settings.refillLeadDays), next: days(patch.refillLeadDays) }] : []),
  ];
  // The model may repeat a value that's already set; only real differences are changes.
  const changes = proposed.filter((c) => c.cur !== c.next);
  const slots = proposedSlots.filter((k) => s.settings.slots[k] !== patch.slots[k]);
  const valid = Settings.safeParse({ ...s.settings, ...patch, slots: { ...s.settings.slots, ...patch.slots } }).success;
  const moving = s.meds.filter((m) => m.active).flatMap((m) => m.slots.filter((k) => slots.includes(k)).map((k) => ({ m, k })));
  const unchanged = !changes.length;
  const one = changes.length === 1 ? changes[0] : null;

  if (streaming) {
    return (
      <Shell label="Care settings">
        <h2 className="cl-dr-title">Preparing the change…</h2>
        <span className="cl-skel" />
        <span className="cl-skel cl-skel--short" />
      </Shell>
    );
  }

  if (!proposed.length) {
    return (
      <Shell label="Care settings" title="Care settings." sub="Nothing to change. Ask to move a dose time or the refill warning.">
        <dl className="cl-dr-card cl-cs-list">
          {SLOTS.map((k) => (
            <div key={k}><dt>{SLOT_LABEL[k]}</dt><dd className="t-label-mono">{s.settings.slots[k]}</dd></div>
          ))}
          <div><dt>Refill warning</dt><dd className="t-label-mono">{days(s.settings.refillLeadDays)} ahead</dd></div>
        </dl>
      </Shell>
    );
  }

  if (!valid) {
    const bad = proposed.find((c) => (c.key === "refillLeadDays" ? !Settings.shape.refillLeadDays.safeParse(p.proposedRefillLeadDays).success : !Settings.shape.slots.shape.morning.safeParse(c.next).success));
    return (
      <Shell label="Care settings">
        <div className="cl-dr-card cl-cs-error" role="alert">
          <h2 className="cl-dr-strong">Couldn’t prepare that change.</h2>
          <p className="t-body-s cl-dr-secondary">
            {bad?.key === "refillLeadDays" ? "The refill warning must be 1 to 14 days." : `“${bad?.next}” isn’t a valid time. Use 24-hour time, like 09:00.`} Your data is safe. Nothing was changed.
          </p>
        </div>
      </Shell>
    );
  }

  const seeToday = (
    <button type="button" className="cl-btn cl-btn--glass" onClick={() => triggerAction(`What does ${s.patient.name} need today?`)}>
      See today’s schedule <span aria-hidden>→</span>
    </button>
  );

  if (done === "applied") {
    return (
      <Shell label="Care settings">
        <div className="cl-dr-card cl-cs-done">
          <h2 className="cl-dr-strong cl-cs-big">{applied.title}</h2>
          <span className="cl-cs-tag cl-cs-tag--ok t-label-mono">Applied</span>
          <p className="cl-dr-secondary">{applied.text}</p>
          {seeToday}
        </div>
      </Shell>
    );
  }

  if (done === "cancelled") {
    return (
      <Shell label="Care settings">
        <div className="cl-dr-card cl-cs-done">
          <h2 className="cl-dr-strong cl-cs-big">Change cancelled.</h2>
          <p className="cl-dr-secondary">Nothing was changed.</p>
        </div>
      </Shell>
    );
  }

  if (unchanged) {
    // Values already match: after a reload this is the applied card (contract §3.4); fresh, it was never needed.
    const same = proposed.length === 1 ? proposed[0] : null;
    return (
      <Shell label="Care settings">
        <div className="cl-dr-card cl-cs-done">
          <h2 className="cl-dr-strong cl-cs-big">{same ? `${same.label} is ${fromHistory ? "" : "already "}${same.next}.` : fromHistory ? "Settings are as proposed." : "Settings are already like this."}</h2>
          {fromHistory && <span className="cl-cs-tag cl-cs-tag--ok t-label-mono">Applied</span>}
          <p className="cl-dr-secondary">Nothing to apply.</p>
          {seeToday}
        </div>
      </Shell>
    );
  }

  if (fromHistory) {
    const again = changes.map((c) => (c.key === "refillLeadDays" ? `set the refill warning to ${c.next}` : `move ${c.label.toLowerCase()} to ${c.next}`)).join(" and ");
    return (
      <Shell label="Care settings">
        <div className="cl-dr-card cl-cs-done">
          <span className="cl-cs-tag t-label-mono">Out of date</span>
          <p className="cl-dr-secondary">This proposal is from an earlier conversation, so it can’t be applied here. Ask again to see a fresh one.</p>
          <button type="button" className="cl-btn cl-btn--glass" onClick={() => triggerAction(`Please ${again}.`)}>Ask again</button>
        </div>
      </Shell>
    );
  }

  const apply = () => {
    setErr(undefined);
    try {
      s.applySettings(patch);
      setApplied({
        title: one ? `${one.label} is now ${one.next}.` : "Settings updated.",
        text: slots.length ? `${moving.length} ${moving.length === 1 ? "dose" : "doses"} moved. Today’s schedule is updated.` : `Refill warnings now start ${patch.refillLeadDays} days ahead.`,
      });
      setDone("applied");
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const title = one ? (one.key === "refillLeadDays" ? `Warn ${one.next} before refills run out?` : `Move ${one.label.toLowerCase()} to ${one.next}?`) : `Change ${changes.length} settings?`;
  const sub = `${slots.length ? `${moving.length} ${moving.length === 1 ? "dose" : "doses"} would move. ` : ""}Nothing changes until you apply.`;

  return (
    <Shell label="Care settings · Proposed change" mint title={title} sub={sub}>
      <div className="cl-dr-card cl-cs-card">
        {p.reason && <p className="t-body-s cl-dr-secondary">“{p.reason}”</p>}
        {changes.map((c) => (
          <div key={c.key} className="cl-cs-pair">
            <div className="cl-cs-box">
              <span className="t-label-mono cl-dr-secondary">Current</span>
              <s className="cl-cs-value">{c.cur}</s>
              <span className="t-body-s cl-dr-secondary">{c.key === "refillLeadDays" ? "Refill warning" : `${c.label} slot`}</span>
            </div>
            <span aria-hidden className="cl-cs-arrow">→</span>
            <div className="cl-cs-box cl-cs-box--new">
              <span className="t-label-mono cl-cs-proposed">Proposed</span>
              <strong className="cl-cs-value">{c.next}</strong>
              <span className="t-body-s cl-dr-secondary">{c.key === "refillLeadDays" ? "Refill warning" : `${c.label} slot`}</span>
            </div>
          </div>
        ))}
        {moving.length > 0 && (
          <>
            <LabelPill>Doses that move · {moving.length}</LabelPill>
            <ul className="cl-cs-doses">
              {moving.map(({ m, k }) => (
                <li key={`${m.id}-${k}`}>
                  <Pill form={m.form} size={32} />
                  <span className="cl-cs-dose">
                    <span className="cl-dr-strong">{m.name}</span>
                    <span className="t-body-s cl-dr-secondary">{[m.strengthText, m.instructionsText].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="t-label-mono cl-dr-secondary">{s.settings.slots[k]} → {patch.slots[k]}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {err && <p className="cl-dr-err" role="alert">{err}</p>}
        <div className="cl-dr-actions">
          <button type="button" className="cl-btn cl-btn--mint" onClick={apply}>Apply</button>
          <button type="button" className="cl-btn cl-btn--glass" onClick={() => setDone("cancelled")}>Cancel</button>
        </div>
      </div>
    </Shell>
  );
}

function Shell({ label, mint, title, sub, children }: { label: string; mint?: boolean; title?: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="cl-dr cl-cs" aria-label="Care settings">
      <span className={mint ? "cl-cs-mint" : undefined}><LabelPill>{label}</LabelPill></span>
      {title && <h2 className="cl-dr-title">{title}</h2>}
      {sub && <p className="cl-dr-title cl-dr-title--muted">{sub}</p>}
      {children}
    </section>
  );
}

export const CareSettings = defineComponent({
  name: "CareSettings",
  description:
    "Proposes a settings change for the caregiver to approve. Pass only the values to change; times are 24-hour HH:MM, " +
    "refill warning days 1–14. Use when the caregiver asks to move dose times or change refill warning days.",
  // Kept loose on purpose: an out-of-range value must reach the card and show an error (FR-21), not vanish.
  props: z.object({
    proposedRefillLeadDays: z.number().int().nullish(),
    proposedMorning: z.string().nullish(),
    proposedNoon: z.string().nullish(),
    proposedEvening: z.string().nullish(),
    proposedBedtime: z.string().nullish(),
    reason: z.string().max(140).nullish(),
  }),
  component: ({ props }) => <CareSettingsView {...props} />,
});
