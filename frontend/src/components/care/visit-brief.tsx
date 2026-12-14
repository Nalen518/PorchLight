"use client";

import { defineComponent, useIsStreaming, useTriggerAction } from "@openuidev/react-lang";
import { useState } from "react";
import { z } from "zod";

import { addDays } from "@/lib/care/dates";
import { homeView, SLOT_LABEL } from "@/lib/care/home";
import { isoDate, useCareStore } from "@/lib/care/store";
import type { ExtractedLine } from "@/lib/care/types";
import { LabelPill } from "@/components/shell/ui";
import "./discharge.css";
import "./visit.css";

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const TAG: Record<ExtractedLine["label"], string> = { NEW: "New", CHANGED: "Changed", STOPPED: "Stopped", SAME: "Same", NOT_MENTIONED: "Not mentioned" };

/** One line of "Changes since discharge", worded from what the caregiver decided. */
function changeText(l: ExtractedLine) {
  const med = [l.name ?? "(unreadable)", l.strengthText].filter(Boolean).join(" ");
  if (l.decision === "rejected") return `${med}, not applied`;
  if (l.decision === "keep") return `${med}, kept as before`;
  if (l.decision === "stop") return `${med}, stopped`;
  return l.label === "STOPPED" || !l.instructionsText ? med : `${med}, ${l.instructionsText}`;
}

// FR-30/FR-31: every line comes from the store; the model only supplies the title and the caregiver's questions.
function VisitBriefView({ visitTitle, questions }: { visitTitle?: string | null; questions?: string[] | null }) {
  const s = useCareStore();
  const streaming = useIsStreaming();
  const triggerAction = useTriggerAction();
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);
  const today = isoDate();

  if (streaming) {
    return (
      <section className="cl-dr cl-vb" aria-label="Visit brief">
        <LabelPill>Visit brief</LabelPill>
        <h2 className="cl-dr-title">Putting the brief together…</h2>
        <span className="cl-skel" />
        <span className="cl-skel cl-skel--short" />
      </section>
    );
  }

  const d = s.discharges.findLast((x) => x.status === "applied");
  if (!d) {
    return (
      <section className="cl-dr cl-vb" aria-label="Visit brief">
        <div className="cl-dr-card cl-vb-empty">
          <h2 className="cl-dr-strong cl-vb-h">Nothing to brief yet.</h2>
          <p className="cl-dr-secondary">Apply a discharge sheet first, then CareLoop can list what changed.</p>
          <button type="button" className="cl-btn cl-btn--mint" onClick={() => triggerAction(`Here are ${s.patient.name}'s discharge papers`)}>
            Check a discharge sheet
          </button>
        </div>
      </section>
    );
  }

  const doctor = s.followUp?.doctor;
  const title = visitTitle || (doctor ? `${doctor} follow-up` : "Doctor's visit");
  const appliedOn = s.changeLog.findLast((c) => c.dischargeId === d.id)?.at ?? d.createdAt;
  const changes = d.lines.filter((l) => l.label !== "SAME");
  const name = (id: string) => s.meds.find((m) => m.id === id)?.name ?? id;
  const missed = s.doseLog
    .filter((e) => e.status === "skipped" && e.date >= addDays(today, -7) && e.date < today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const { week } = homeView(s, today);
  const qs = (questions ?? []).filter((q) => q.trim()).slice(0, 8);
  const sub = [
    s.followUp && day(s.followUp.date),
    `for ${s.patient.name}`,
    `since discharge ${day(appliedOn)}`,
  ].filter(Boolean).join(" · ");
  const taken = week.due ? `${week.taken} of ${week.due} doses taken (${Math.round((week.taken / week.due) * 100)}%).` : "";

  const text = [
    `Visit brief · ${title}`,
    sub,
    "",
    "1. Changes since discharge",
    ...(changes.length ? changes.map((l) => `- ${TAG[l.label]}: ${changeText(l)}`) : ["- None"]),
    "",
    "2. Missed doses, last 7 days",
    ...(missed.length ? missed.map((e) => `- ${day(e.date)}: ${name(e.medId)}, ${SLOT_LABEL[e.slot].toLowerCase()}, skipped${e.reason ? ` (${e.reason})` : ""}`) : ["- None"]),
    ...(taken ? [taken] : []),
    "",
    `3. Questions for ${doctor ?? "the doctor"}`,
    ...(qs.length ? qs.map((q) => `- [ ] ${q}`) : ["- None yet"]),
    "",
    "Made with CareLoop. CareLoop organises information. It is not medical advice.",
  ].join("\n");

  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setCopied("ok"),
      () => setCopied("failed"),
    );

  return (
    <section className="cl-dr cl-vb" aria-label="Visit brief">
      <div className="cl-vb-top">
        <div>
          <span className="cl-vb-mint"><LabelPill>Visit brief · One page</LabelPill></span>
          <h2 className="cl-dr-title">Ready for {doctor ?? "the visit"}.</h2>
          <p className="cl-dr-title cl-dr-title--muted">
            {plural(changes.length, "change")}, {missed.length} missed, {plural(qs.length, "question")}.
          </p>
        </div>
        <div className="cl-dr-actions cl-vb-buttons">
          <button type="button" className="cl-btn cl-btn--mint" onClick={() => window.print()}>Print</button>
          <button type="button" className="cl-btn cl-btn--glass" onClick={copy}>Copy text</button>
        </div>
      </div>
      {copied && (
        <p className={copied === "ok" ? "cl-vb-copied" : "cl-dr-err"} role="status">
          {copied === "ok" ? "✓ Copied to clipboard. Paste it into an email or the clinic portal." : "Couldn’t copy. Select the brief and copy it yourself."}
        </p>
      )}

      <div className="cl-vb-stage">
        <article className="cl-vb-sheet" aria-label="Brief">
          <header className="cl-vb-head">
            {/* eslint-disable-next-line @next/next/no-img-element -- Figma logo */}
            <img src="/figma/logo.svg" alt="" width={28} height={28} />
            <div>
              <h3 className="cl-vb-h">Visit brief · {title}</h3>
              <p className="t-body-s cl-dr-secondary">{sub}</p>
            </div>
          </header>

          <h4 className="cl-vb-sec"><span className="t-label-mono">01</span> Changes since discharge</h4>
          {changes.length ? (
            <ul className="cl-vb-list">
              {changes.map((l) => (
                <li key={l.id}>
                  <span className={`cl-dr-tag cl-dr-tag--${l.label} t-label-mono`}>{TAG[l.label]}</span>
                  {changeText(l)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="cl-dr-secondary">No medicines changed.</p>
          )}

          <h4 className="cl-vb-sec"><span className="t-label-mono">02</span> Missed doses, last 7 days</h4>
          {missed.length ? (
            <table className="cl-vb-table">
              <thead className="t-label-mono"><tr><th>Date</th><th>Dose</th><th>Note</th></tr></thead>
              <tbody>
                {missed.map((e) => (
                  <tr key={`${e.date}-${e.medId}-${e.slot}`}>
                    <td>{day(e.date)}</td>
                    <td>{name(e.medId)} · {SLOT_LABEL[e.slot].toLowerCase()}</td>
                    <td className="cl-dr-secondary">skipped{e.reason ? `, ${e.reason}` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="cl-dr-secondary">No missed doses.</p>
          )}
          {taken && <p className="t-body-s cl-dr-secondary">{taken}</p>}

          <h4 className="cl-vb-sec"><span className="t-label-mono">03</span> Questions for {doctor ?? "the doctor"}</h4>
          {qs.length ? (
            <ul className="cl-vb-list cl-vb-qs">
              {qs.map((q, i) => <li key={i}><span aria-hidden>☐</span>{q}</li>)}
            </ul>
          ) : (
            <p className="cl-dr-secondary">None yet. Ask CareLoop to add a question.</p>
          )}

          <footer className="t-body-s cl-dr-secondary cl-vb-foot">Made with CareLoop. CareLoop organises information. It is not medical advice.</footer>
        </article>
      </div>
    </section>
  );
}

export const VisitBrief = defineComponent({
  name: "VisitBrief",
  description:
    "One-page brief for a doctor's follow-up visit: medication changes since discharge, missed doses in the last 7 days, " +
    "and the caregiver's questions. Use for appointment prep or summaries. Pass only questions the caregiver raised.",
  props: z.object({
    visitTitle: z.string().max(80).nullish(),
    questions: z.array(z.string().max(200)).max(8).nullish(),
  }),
  component: ({ props }) => <VisitBriefView visitTitle={props.visitTitle} questions={props.questions} />,
});
