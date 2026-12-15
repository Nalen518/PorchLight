"use client";

import { defineComponent, useTriggerAction } from "@openuidev/react-lang";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

import { LabelPill, Pill } from "@/components/shell/ui";
import { ApiError, ContractError } from "@/lib/api";
import { allowedDecisions, isDecided } from "@/lib/care/diff";
import { extractDischarge } from "@/lib/care/extract";
import { shrinkPhoto } from "@/lib/care/photo";
import { SAMPLE_DISCHARGE_TEXT } from "@/lib/care/sample-discharge";
import { SLOTS, useCareStore } from "@/lib/care/store";
import type { Discharge, ExtractRequest, ExtractedLine, Slot } from "@/lib/care/types";
import "./discharge.css";

const SLOT_NAME: Record<Slot, string> = { morning: "Morning", noon: "Noon", evening: "Evening", bedtime: "Bedtime" };
const TAG: Record<ExtractedLine["label"], string> = { NEW: "New", CHANGED: "Changed", STOPPED: "Stopped", SAME: "Same", NOT_MENTIONED: "Not mentioned" };
const DONE: Record<ExtractedLine["decision"], string> = { pending: "", confirmed: "✓ Confirmed", rejected: "Rejected", keep: "✓ Kept", stop: "✓ Stopped" };

type Phase = { kind: "intake" } | { kind: "extracting" } | { kind: "error"; message: string; req: ExtractRequest };

// FR-8: photos stay in memory for this session only, never in localStorage. A reload keeps the lines, not the photo.
const photos = new Map<string, string>();

const messageOf = (e: unknown) =>
  e instanceof ApiError
    ? e.message
    : e instanceof ContractError
      ? "Porchlight got an answer it couldn’t read. Try again."
      : (e as Error).message || "Something went wrong.";

/** Which group a line sits in. A line with a check goes to "Needs a check" whatever its label. */
const groupOf = (l: ExtractedLine) => (l.check || l.label === "NOT_MENTIONED" ? "CHECK" : l.label);
const GROUPS = [
  ["NEW", "New"],
  ["CHANGED", "Changed"],
  ["STOPPED", "Stopped"],
  ["CHECK", "Needs a check"],
] as const;

function DischargeReviewView({ dischargeId }: { dischargeId?: string }) {
  const discharges = useCareStore((s) => s.discharges);
  const createDischargeDraft = useCareStore((s) => s.createDischargeDraft);
  const [localId, setLocalId] = useState<string>();
  const [phase, setPhase] = useState<Phase | null>(null);
  const [text, setText] = useState("");
  const [photoErr, setPhotoErr] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);
  const ctrl = useRef<AbortController>(null);
  useEffect(() => () => ctrl.current?.abort(), []);

  // §3.3: the id the model gave (or the one just made here); without one, the latest discharge.
  const id = localId ?? dischargeId;
  const d = id ? discharges.find((x) => x.id === id) : discharges.at(-1);

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    setPhotoErr(undefined);
    try {
      check({ kind: "image", imageDataUrl: await shrinkPhoto(file), mimeType: "image/jpeg" });
    } catch (e) {
      setPhotoErr((e as Error).message);
    }
  }

  async function check(req: ExtractRequest) {
    ctrl.current?.abort();
    const c = (ctrl.current = new AbortController());
    setPhase({ kind: "extracting" });
    try {
      const res = await extractDischarge(req, c.signal);
      const newId = req.kind === "text" ? createDischargeDraft("text", req.text, res) : createDischargeDraft("photo", null, res);
      if (req.kind === "image") photos.set(newId, req.imageDataUrl);
      setLocalId(newId);
      setPhase(null);
    } catch (e) {
      if (c.signal.aborted) return; // Cancel or unmount, whatever error the abort surfaced as
      setPhase({ kind: "error", message: messageOf(e), req });
    }
  }

  if (phase?.kind === "extracting") {
    return (
      <Page title="Reading the sheet…" sub="Nothing changes until you press Apply.">
        <div className="cl-dr-card cl-dr-progress" role="status" aria-live="polite">
          <span className="cl-skel" />
          <span className="cl-skel cl-dr-skel--full" />
          <span className="cl-skel cl-skel--short" />
          <button type="button" className="cl-btn cl-btn--glass" onClick={() => { ctrl.current?.abort(); setPhase({ kind: "intake" }); }}>
            Cancel
          </button>
        </div>
      </Page>
    );
  }

  if (phase?.kind === "error") {
    return (
      <Page title="The sheet wasn’t checked." sub="Nothing was changed.">
        <div className="cl-dr-card cl-dr-error" role="alert">
          <div className="cl-dr-error__body">
            <Pill form="tablet" />
            <p>{phase.message}</p>
          </div>
          <div className="cl-dr-actions">
            <button type="button" className="cl-btn cl-btn--mint" onClick={() => check(phase.req)}>
              Retry
            </button>
            <button type="button" className="cl-btn cl-btn--glass" onClick={() => { if (phase.req.kind === "text") setText(phase.req.text); setPhase({ kind: "intake" }); }}>
              {phase.req.kind === "text" ? "Edit the text" : "Back"}
            </button>
          </div>
        </div>
      </Page>
    );
  }

  if (!d || phase?.kind === "intake") {
    const ok = text.trim().length >= 20;
    return (
      <Page title="Check the discharge sheet." sub="Line by line, before anything changes.">
        {id && !d && !phase && <p className="cl-dr-note">That review isn’t on this device.</p>}
        <div className="cl-dr-intake">
          <form className="cl-dr-card cl-dr-intake__card" onSubmit={(e) => { e.preventDefault(); if (ok) check({ kind: "text", text }); }}>
            <label htmlFor="cl-dr-text" className="cl-dr-strong">Paste the sheet text</label>
            <textarea
              id="cl-dr-text"
              className="cl-dr-textarea"
              value={text}
              maxLength={20_000}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g. “DISCHARGE MEDICATIONS: Furosemide 20 mg once daily (NEW)…”"
            />
            <div className="cl-dr-actions">
              <button type="submit" className="cl-btn cl-btn--mint" disabled={!ok}>
                Check it <span aria-hidden>→</span>
              </button>
              <button type="button" className="cl-btn cl-btn--glass" onClick={() => setText(SAMPLE_DISCHARGE_TEXT)}>
                Load sample discharge
              </button>
              <button type="button" className="cl-btn cl-btn--outline" onClick={() => fileRef.current?.click()}>
                Upload photo
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                aria-label="Discharge sheet photo"
                onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ""; }}
              />
            </div>
            {photoErr && <p className="cl-dr-err" role="alert">{photoErr}</p>}
            <p className="t-body-s cl-muted">Paste text, load the sample, or upload a photo of the sheet. Sample data only.</p>
          </form>
          <div className="cl-dr-side">
            {/* eslint-disable-next-line @next/next/no-img-element -- Figma illustration, decorative */}
            <img className="cl-art-light" src="/figma/organiser.svg" alt="" width={426} height={236} />
            {/* eslint-disable-next-line @next/next/no-img-element -- Figma illustration, decorative */}
            <img className="cl-art-dark" src="/figma/organiser-dark.svg" alt="" width={426} height={236} />
            <ol className="cl-dr-steps">
              <li>We read every line on the sheet.</li>
              <li>You confirm, edit or reject each one.</li>
              <li>Nothing changes until you press Apply.</li>
            </ol>
          </div>
        </div>
      </Page>
    );
  }

  return d.status === "applied" ? (
    <Applied d={d} onAnother={() => { setText(""); setPhase({ kind: "intake" }); }} />
  ) : (
    <Review d={d} />
  );
}

function Page({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="cl-dr" aria-label="Discharge review">
      <LabelPill>Discharge review</LabelPill>
      <h2 className="cl-dr-title">{title}</h2>
      <p className="cl-dr-title cl-dr-title--muted">{sub}</p>
      {children}
    </section>
  );
}

function Review({ d }: { d: Discharge }) {
  const patient = useCareStore((s) => s.patient.name);
  const applyDischarge = useCareStore((s) => s.applyDischarge);
  const [selected, setSelected] = useState<string>();
  const [err, setErr] = useState<string>();

  const decided = d.lines.filter(isDecided).length;
  const left = d.lines.length - decided;
  const pharmacist = d.lines.filter((l) => l.check === "timing" || l.label === "NOT_MENTIONED").length;
  const sheet = d.sourceText?.split("\n") ?? [];
  const lineNo = (l: ExtractedLine) => (l.sourceQuote ? sheet.findIndex((s) => s.includes(l.sourceQuote)) + 1 : 0);
  const hit = d.lines.find((l) => l.id === selected);
  const same = d.lines.filter((l) => groupOf(l) === "SAME");

  function apply() {
    try {
      applyDischarge(d.id);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <Page
      title={`${d.lines.length} ${d.lines.length === 1 ? "line" : "lines"} to check.`}
      sub={pharmacist ? `${pharmacist} need${pharmacist === 1 ? "s" : ""} the pharmacist.` : "Nothing changes until you press Apply."}
    >
      <div className="cl-dr-review">
        {(sheet.length > 0 || d.source === "photo") && (
          <aside className="cl-dr-card cl-dr-sheet" aria-label="The sheet">
            <div className="cl-dr-sheet__head">
              <span className="cl-dr-strong">The sheet</span>
              {d.sourceText === SAMPLE_DISCHARGE_TEXT && <span className="t-label-mono cl-muted">Sample data</span>}
            </div>
            {d.source === "photo" &&
              (photos.has(d.id) ? (
                // eslint-disable-next-line @next/next/no-img-element -- in-memory data URL
                <img className="cl-dr-photo" src={photos.get(d.id)} alt="Photo of the discharge sheet" />
              ) : (
                <p className="t-body-s cl-muted">The photo isn’t kept after a reload. The lines are saved.</p>
              ))}
            <ol>
              {sheet.map((s, i) => (
                <li key={i} className={hit && lineNo(hit) === i + 1 ? "is-hit" : undefined}>
                  {s}
                </li>
              ))}
            </ol>
          </aside>
        )}

        <div className="cl-dr-groups">
          {d.warnings.length > 0 && (
            <ul className="cl-dr-warn" aria-label="Warnings from the sheet">
              {d.warnings.map((w) => <li key={w}>{w}</li>)}
            </ul>
          )}
          {GROUPS.map(([key, name]) => {
            const lines = d.lines.filter((l) => groupOf(l) === key);
            if (!lines.length) return null;
            return (
              <section key={key} className="cl-dr-group" aria-label={name}>
                <div className="cl-dr-group__head"><LabelPill>{name} · {lines.length}</LabelPill></div>
                {lines.map((l) => (
                  <Line key={l.id} d={d} l={l} no={lineNo(l)} patient={patient} onSelect={() => setSelected(l.id)} />
                ))}
              </section>
            );
          })}
          {same.length > 0 && (
            <details className="cl-dr-card cl-dr-same">
              <summary>
                <span className="cl-dr-tag cl-dr-tag--SAME t-label-mono">Same</span>
                <span className="cl-dr-same__text">
                  {same.length} {same.length === 1 ? "medicine" : "medicines"} unchanged · {same.map((l) => l.name).join(", ")}
                </span>
                <span className="cl-dr-same__show" aria-hidden>Show</span>
              </summary>
              {same.map((l) => (
                <Line key={l.id} d={d} l={l} no={lineNo(l)} patient={patient} onSelect={() => setSelected(l.id)} />
              ))}
            </details>
          )}
        </div>
      </div>

      <div className="cl-dr-apply">
        <span className="cl-dr-dots" aria-hidden>
          {d.lines.map((l) => <i key={l.id} className={isDecided(l) ? "is-done" : undefined} />)}
        </span>
        <p className="cl-dr-strong" aria-live="polite">
          {decided} of {d.lines.length} decided{left ? ` · ${left} still to decide` : ""}
        </p>
        <button type="button" className="cl-btn cl-btn--mint" disabled={left > 0} onClick={apply}>
          Apply changes <span aria-hidden>→</span>
        </button>
      </div>
      {err && <p className="cl-dr-err" role="alert">{err}</p>}
    </Page>
  );
}

function Line({ d, l, no, patient, onSelect }: { d: Discharge; l: ExtractedLine; no: number; patient: string; onSelect: () => void }) {
  const med = useCareStore((s) => s.meds.find((m) => m.id === l.matchedMedId));
  const times = useCareStore((s) => s.settings.slots);
  const decideLine = useCareStore((s) => s.decideLine);
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState<string>();
  const allowed = allowedDecisions(l);
  const slotText = (slots: Slot[]) => slots.map((s) => `${SLOT_NAME[s]} ${times[s]}`).join(", ");

  function decide(decision: ExtractedLine["decision"], edits?: Parameters<typeof decideLine>[3]) {
    try {
      decideLine(d.id, l.id, decision, edits);
      setErr(undefined);
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    }
  }

  const strength =
    l.label === "CHANGED" && med?.strengthText && l.strengthText && med.strengthText !== l.strengthText
      ? `${med.strengthText} → ${l.strengthText}`
      : (l.strengthText ?? (l.label === "STOPPED" || l.label === "NOT_MENTIONED" ? "" : "? check"));
  const where = no ? ` · sheet line ${no}` : "";
  const sameSlots = !!med && med.slots.length === l.slots.length && med.slots.every((x) => l.slots.includes(x));
  const detail =
    l.check === "illegible"
      ? "Part of this line couldn’t be read."
      : l.check === "timing"
        ? `Sheet says “${l.instructionsText}”, ${patient} takes it at ${slotText(l.slots).toLowerCase()}.`
        : l.label === "NOT_MENTIONED"
          ? `On ${patient}’s list, not on the sheet.`
          : l.label === "STOPPED"
            ? `Stop${l.matchedMedId ? "" : ` · not on ${patient}’s list`}${where}`
            : l.label === "CHANGED" || l.label === "SAME"
              ? `${l.instructionsText ?? ""}${l.slots.length ? ` · ${slotText(l.slots)}${sameSlots ? " (current time kept)" : ""}` : ""}${where}`
              : `${l.instructionsText ?? "? check"}${where}`;
  const ask =
    l.check === "illegible"
      ? "Edit it to fill in what the sheet says before it can be confirmed."
      : l.check === "timing"
        ? "Ask the pharmacist: which time is right?"
        : l.label === "NOT_MENTIONED"
          ? "Ask the pharmacist: keep or stop?"
          : null;
  const needsSlot = l.label === "NEW" && !l.check && l.decision === "pending" && !!l.name;

  return (
    <article className={`cl-dr-card cl-dr-line${ask ? " cl-dr-line--check" : ""}`} onFocusCapture={onSelect} onPointerEnter={onSelect}>
      <div className="cl-dr-line__top">
        <Pill form={med?.form} size={32} />
        <div className="cl-dr-line__text">
          <p className="cl-dr-strong">{l.name ?? "Name unreadable"} {strength}</p>
          <p className="t-body-s cl-dr-secondary">{detail}</p>
        </div>
        <span className={`cl-dr-tag cl-dr-tag--${l.check ? "CHECK" : l.label} t-label-mono`}>{l.check ? "? Check" : TAG[l.label]}</span>
      </div>
      {ask && l.decision === "pending" && <p className="cl-dr-ask">{ask}</p>}

      {editing ? (
        <EditForm
          l={l}
          slotText={(s) => `${SLOT_NAME[s]} ${times[s]}`}
          onCancel={() => { setEditing(false); setErr(undefined); }}
          onSave={(edits) => decide("pending", edits) && setEditing(false)}
        />
      ) : l.decision === "pending" ? (
        <div className="cl-dr-actions">
          {(l.label !== "NOT_MENTIONED" && !l.check) && (
            <button type="button" className="cl-btn cl-btn--mint" disabled={!allowed.includes("confirmed")} onClick={() => decide("confirmed")}>
              Confirm
            </button>
          )}
          {allowed.includes("keep") && (
            <button type="button" className="cl-btn cl-btn--outline" onClick={() => decide("keep")}>Keep</button>
          )}
          <button type="button" className="cl-btn cl-btn--glass" onClick={() => setEditing(true)}>Edit</button>
          {allowed.includes("stop") && (
            <button type="button" className="cl-btn cl-btn--glass" onClick={() => decide("stop")}>Stop</button>
          )}
          {allowed.includes("rejected") && (
            <button type="button" className="cl-btn cl-btn--glass" onClick={() => decide("rejected")}>Reject</button>
          )}
        </div>
      ) : (
        <div className="cl-dr-actions">
          <span className={`cl-dr-done${l.decision === "rejected" ? " cl-dr-done--no" : ""}`}>{DONE[l.decision]}</span>
          <button type="button" className="cl-dr-link" onClick={() => decide("pending")} aria-label={`Undo ${l.name ?? "line"}`}>Undo</button>
        </div>
      )}

      {needsSlot && !editing && (
        <SlotPicker
          slots={l.slots}
          label={(s) => `${SLOT_NAME[s]} ${times[s]}`}
          onToggle={(s) => {
            const slots = l.slots.includes(s) ? l.slots.filter((x) => x !== s) : SLOTS.filter((x) => x === s || l.slots.includes(x));
            decide("pending", { name: l.name!, strengthText: l.strengthText, instructionsText: l.instructionsText, slots });
          }}
        />
      )}
      {err && <p className="cl-dr-err" role="alert">{err}</p>}
    </article>
  );
}

function SlotPicker({ slots, label, onToggle }: { slots: Slot[]; label: (s: Slot) => string; onToggle: (s: Slot) => void }) {
  return (
    <fieldset className="cl-dr-slots">
      <legend className="t-body-s cl-dr-secondary">Give it at</legend>
      {SLOTS.map((s) => (
        <button key={s} type="button" className="cl-dr-slot" aria-pressed={slots.includes(s)} onClick={() => onToggle(s)}>
          {slots.includes(s) && <span aria-hidden>✓ </span>}
          {label(s)}
        </button>
      ))}
    </fieldset>
  );
}

function EditForm({ l, slotText, onCancel, onSave }: {
  l: ExtractedLine;
  slotText: (s: Slot) => string;
  onCancel: () => void;
  onSave: (e: { name: string; strengthText: string | null; instructionsText: string | null; slots: Slot[] }) => void;
}) {
  const [name, setName] = useState(l.name ?? "");
  const [strength, setStrength] = useState(l.strengthText ?? "");
  const [instructions, setInstructions] = useState(l.instructionsText ?? "");
  const [slots, setSlots] = useState<Slot[]>(l.slots);
  return (
    <form
      className="cl-dr-edit"
      onSubmit={(e) => { e.preventDefault(); onSave({ name, strengthText: strength, instructionsText: instructions, slots }); }}
    >
      <label>Name<input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></label>
      <label>Strength<input value={strength} onChange={(e) => setStrength(e.target.value)} placeholder="as written, e.g. 20 mg" /></label>
      <label>Instructions<input value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="as written on the sheet" /></label>
      {l.label !== "STOPPED" && (
        <SlotPicker slots={slots} label={slotText} onToggle={(s) => setSlots((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : SLOTS.filter((x) => x === s || cur.includes(x))))} />
      )}
      <div className="cl-dr-actions">
        <button type="submit" className="cl-btn cl-btn--mint">Save</button>
        <button type="button" className="cl-btn cl-btn--glass" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function Applied({ d, onAnother }: { d: Discharge; onAnother: () => void }) {
  const patient = useCareStore((s) => s.patient.name);
  const triggerAction = useTriggerAction();
  const count = (f: (l: ExtractedLine) => boolean) => d.lines.filter(f).length;
  const added = count((l) => l.label === "NEW" && l.decision === "confirmed");
  const changed = count((l) => l.label === "CHANGED" && l.decision === "confirmed");
  // A STOPPED line not on the list changes nothing (applyDischarge logs it only).
  const stopped = count((l) => (l.decision === "stop" || (l.label === "STOPPED" && l.decision === "confirmed")) && !!l.matchedMedId);
  const kept = count((l) => l.decision === "keep");
  const total = added + changed + stopped;

  return (
    <section className="cl-dr cl-dr-applied" aria-label="Discharge review">
      {/* eslint-disable-next-line @next/next/no-img-element -- Figma sticker, decorative */}
      <img src="/porchlight/sticker-discharge-checked.svg" alt="" width={168} height={168} />
      <h2 className="cl-dr-title">Discharge applied.</h2>
      <p className="cl-dr-title cl-dr-title--muted">
        {total ? `${total} ${total === 1 ? "change" : "changes"} saved to ${patient}’s list.` : `No changes to ${patient}’s list.`}
      </p>
      <p className="cl-dr-summary">
        {added > 0 && <span className="cl-dr-tag cl-dr-tag--NEW t-label-mono">{added} new</span>}
        {changed > 0 && <span className="cl-dr-tag cl-dr-tag--CHANGED t-label-mono">{changed} changed</span>}
        {stopped > 0 && <span className="cl-dr-tag cl-dr-tag--STOPPED t-label-mono">{stopped} stopped</span>}
        {kept > 0 && <span className="t-body-s cl-dr-secondary">+ {kept} kept as before</span>}
      </p>
      <div className="cl-dr-actions cl-dr-actions--center">
        <button type="button" className="cl-btn cl-btn--mint" onClick={() => triggerAction(`What does ${patient} need today?`)}>
          See today’s schedule <span aria-hidden>→</span>
        </button>
        <button type="button" className="cl-btn cl-btn--glass" onClick={onAnother}>Review another sheet</button>
      </div>
    </section>
  );
}

export const DischargeReview = defineComponent({
  name: "DischargeReview",
  description:
    "Hospital discharge sheet review. Without dischargeId shows intake (paste text, load sample); " +
    "with dischargeId shows the line-by-line diff to confirm. Use whenever the caregiver mentions discharge, " +
    "leaving hospital, or new prescription papers. Reads medication data itself: never pass medication names or doses.",
  props: z.object({ dischargeId: z.string().optional() }),
  component: ({ props }) => <DischargeReviewView dischargeId={props.dischargeId} />,
});
