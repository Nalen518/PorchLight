"use client";

import { defineComponent } from "@openuidev/react-lang";
import { useState } from "react";
import { z } from "zod";

import { isoDate, useCareStore } from "@/lib/care/store";
import type { Med } from "@/lib/care/types";
import { homeView, weekdayOf } from "@/lib/care/home";
import { LabelPill, Pill } from "@/components/shell/ui";
import "./discharge.css";
import "./refill.css";

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

// FR-12/FR-13: every figure comes from the store; the buttons only call markRefill.
function RefillAlertView({ withinDays }: { withinDays?: number }) {
  const s = useCareStore();
  const today = isoDate();
  const within = withinDays ?? s.settings.refillLeadDays;
  const [pickedFrom, setPickedFrom] = useState<Med[]>([]); // the med as it was before Picked up, for Undo
  const picked = pickedFrom.map((m) => m.id);
  const [err, setErr] = useState<string>();

  const all = homeView(s, today).refills;
  const due = all.filter((r) => r.left <= within && r.med.refillStatus !== "ordered" && !picked.includes(r.med.id));
  const ordered = all.filter((r) => r.med.refillStatus === "ordered");
  const fine = all.filter((r) => !due.includes(r) && !ordered.includes(r) && !picked.includes(r.med.id));
  const others = ordered.length + fine.length;
  // Ordered isn't in hand yet: inside the window it still runs out, so it isn't "fine".
  const waiting = ordered.filter((r) => r.left <= within).length;
  const okay = others - waiting;

  const act = (f: () => void) => {
    setErr(undefined);
    try {
      f();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const mark = (med: Med, kind: "ordered" | "pickedUp") =>
    act(() => {
      s.markRefill(med.id, kind);
      if (kind === "pickedUp") setPickedFrom((p) => [...p, med]);
    });
  const undo = (prev: Med) =>
    act(() => {
      s.undoRefill(prev);
      setPickedFrom((p) => p.filter((m) => m.id !== prev.id));
    });

  const first = due[0];
  const when = first && (first.left <= 0 ? "now" : first.left === 1 ? "tomorrow" : first.left <= 6 ? weekdayOf(first.runsOutOn) : `on ${day(first.runsOutOn)}`);
  const title = !due.length ? "No refills due." : due.length === 1 ? `One refill due ${when}.` : `${due.length} refills due, the first ${when}.`;
  const sub = waiting
    ? `${waiting}${due.length ? " more" : ""} ordered, waiting for pick-up.`
    : !due.length
      ? `Nothing runs out in the next ${within} days.`
      : okay
        ? `${okay === 1 ? "One more is" : `${okay} more are`} fine for now.`
        : "Nothing else is tracked.";

  return (
    <section className="cl-dr cl-rf" aria-label="Refills">
      <LabelPill>Refills</LabelPill>
      <h2 className="cl-dr-title">{title}</h2>
      <p className="cl-dr-title cl-dr-title--muted">{sub}</p>
      {err && <p className="cl-dr-err" role="alert">{err}</p>}

      <div className="cl-rf-grid">
        {(due.length > 0 || picked.length > 0) && (
          <div className="cl-rf-col">
            {due.map(({ med, left, runsOutOn }) => (
              <article key={med.id} className="cl-dr-card cl-rf-due" aria-label={`${med.name} refill`}>
                <header className="cl-rf-head">
                  <Pill form={med.form} size={48} />
                  <span className="cl-rf-name">
                    <span className="cl-dr-strong">{med.name} {med.strengthText}</span>
                    <span className="t-body-s cl-dr-secondary">{med.supplyDays}-day supply</span>
                  </span>
                  <span className="cl-rf-tag cl-rf-tag--due t-label-mono">Due</span>
                </header>
                <p className="cl-rf-count">
                  <span className="cl-rf-big">{Math.max(0, left)}</span>
                  <span className="cl-dr-secondary">days left · {left <= 0 ? "ran out" : "runs out"} {day(runsOutOn)}</span>
                </p>
                <div className="cl-dr-actions">
                  <button type="button" className="cl-btn cl-btn--mint" onClick={() => mark(med, "ordered")}>Mark ordered</button>
                  <button type="button" className="cl-btn cl-btn--glass" onClick={() => mark(med, "pickedUp")}>Picked up</button>
                </div>
              </article>
            ))}
            {all.filter((r) => picked.includes(r.med.id)).map(({ med, left }) => (
              <article key={med.id} className="cl-dr-card cl-rf-small" aria-label={`${med.name} refill`}>
                <header className="cl-rf-head">
                  <Pill form={med.form} size={36} />
                  <span className="cl-dr-strong">{med.name} {med.strengthText}</span>
                </header>
                <p className="cl-dr-strong cl-rf-done">✓ Picked up · {left} days left</p>
                <button type="button" className="cl-btn cl-btn--glass" aria-label={`Undo ${med.name} picked up`} onClick={() => undo(pickedFrom.find((m) => m.id === med.id)!)}>
                  Undo
                </button>
              </article>
            ))}
          </div>
        )}

        {others > 0 && (
          <div className="cl-rf-col">
            {ordered.map(({ med, left }) => (
              <article key={med.id} className="cl-dr-card cl-rf-small" aria-label={`${med.name} refill`}>
                <header className="cl-rf-head">
                  <Pill form={med.form} size={36} />
                  <span className="cl-dr-strong cl-rf-name">{med.name} {med.strengthText}</span>
                  <span className="cl-rf-tag t-label-mono">Ordered</span>
                </header>
                <p className="cl-rf-count">
                  <span className="cl-rf-mid">{Math.max(0, left)}</span>
                  <span className="cl-dr-secondary">days{med.orderedOn ? ` · ordered ${day(med.orderedOn).split(" ")[0]}` : ""}</span>
                </p>
                <div className="cl-dr-actions">
                  <button type="button" className="cl-btn cl-btn--glass" onClick={() => mark(med, "pickedUp")}>Picked up</button>
                </div>
              </article>
            ))}
            {fine.map(({ med, left }) => (
              <article key={med.id} className="cl-dr-card cl-rf-small cl-rf-fine" aria-label={`${med.name} refill`}>
                <Pill form={med.form} size={36} />
                <span className="cl-dr-strong cl-rf-name">{med.name} {med.strengthText}</span>
                <span className="t-label-mono cl-dr-secondary">{left} days</span>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export const RefillAlert = defineComponent({
  name: "RefillAlert",
  description: "Medications running low within N days, with order/pick-up buttons. Use for refills, pharmacy, running out.",
  props: z.object({ withinDays: z.number().int().min(1).max(30).optional() }),
  component: ({ props }) => <RefillAlertView withinDays={props.withinDays} />,
});
