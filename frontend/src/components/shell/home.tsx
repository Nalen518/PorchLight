"use client";

import type { ReactNode } from "react";

import { SLOT_LABEL, weekdayOf, type HomeView } from "@/lib/care/home";

import { Icon, LabelPill, Pill } from "./ui";

type Props = { v: HomeView; patient: string; askBar: ReactNode; onAsk: (prompt: string) => void };

const visitPrompt = (doctor?: string) =>
  doctor ? `Prep me for ${doctor}: make a visit brief` : "Make a visit brief for his next doctor's appointment";

function LinkButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="cl-link t-number-mono" onClick={onClick}>
      {children} <Icon name="arrow-link" size={16} />
    </button>
  );
}

export function Home({ v, patient, askBar, onAsk }: Props) {
  const nextSlot = v.current;
  return (
    <>
      <section className="cl-hero">
        <div className="cl-hero__left">
          <span className="cl-daybadge">
            {v.dayNumber != null && <span className="cl-daybadge__num">{v.dayNumber}</span>}
            <span className="cl-daybadge__label">
              {v.dayNumber != null ? `Day ${v.dayNumber} home · ` : ""}
              {v.dateLabel}
            </span>
          </span>
          <h1 className="cl-headline">
            {v.total === 0 ? "No doses today." : `${v.taken} of ${v.total} taken today.`}
          </h1>
          <p className="cl-sub t-body-l">{patient}&rsquo;s medicines, in one calm place.</p>

          {v.slots.length > 0 && (
            <ol className="cl-slots" aria-label="Today's slots">
              {v.slots.map((s) => (
                <li key={s.slot} className={`cl-slot cl-slot--${s.state}`}>
                  {s.state === "done" ? <Icon name="check-slot" size={16} /> : null}
                  {s.state === "done" ? SLOT_LABEL[s.slot] : `${SLOT_LABEL[s.slot]} · ${s.time}`}
                  <span className="cl-sr">{s.state === "done" ? " — done" : s.state === "current" ? " — next" : ""}</span>
                </li>
              ))}
            </ol>
          )}

          {v.doses.length > 0 && (
            <ul className="cl-pills" aria-label="Today's doses">
              {v.doses.map((d) => {
                const isNext = d.slot === nextSlot && d.status === "pending";
                return (
                  <li key={`${d.med.id}-${d.slot}`} className={isNext ? "cl-pill cl-pill--next" : "cl-pill"}>
                    <span className="cl-pill__art">
                      <Pill form={d.med.form} dim={!isNext && d.status !== "taken"} />
                      {d.status === "taken" && (
                        <span className="cl-pill__tick">
                          <Icon name="check-tick" size={12} />
                        </span>
                      )}
                    </span>
                    <span className="t-label-mono">{isNext ? "Next" : d.status === "skipped" ? "Skipped" : d.time}</span>
                    <span className="cl-sr">
                      {d.med.name}, {SLOT_LABEL[d.slot]}, {d.status === "pending" ? "to do" : d.status}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="cl-desktop-only">
            {askBar}
            <div className="cl-starters">
              {[
                { label: "Discharge papers", prompt: `Here are ${patient}'s discharge papers` },
                { label: "Morning pills to 9", prompt: "Move his morning pills to 9" },
                { label: v.visit ? `Prep for ${v.visit.doctor}` : "Prep for a visit", prompt: visitPrompt(v.visit?.doctor) },
              ].map((s) => (
                <button key={s.label} type="button" className="cl-starter t-body-s" onClick={() => onAsk(s.prompt)}>
                  {s.label} ↗
                </button>
              ))}
            </div>
          </div>
        </div>
        {/* Figma has a light and a dark version; CSS shows the one for the current theme. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- Figma illustration, decorative */}
        <img className="cl-hero__art cl-art-light" src="/figma/organiser.svg" alt="" width={426} height={236} />
        {/* eslint-disable-next-line @next/next/no-img-element -- Figma illustration, decorative */}
        <img className="cl-hero__art cl-art-dark" src="/figma/organiser-dark.svg" alt="" width={426} height={236} />
      </section>

      {/* eslint-disable-next-line @next/next/no-img-element -- Figma decor */}
      <img className="cl-wave cl-art-light" src="/figma/wave.svg" alt="" width={640} height={150} />
      {/* eslint-disable-next-line @next/next/no-img-element -- Figma decor */}
      <img className="cl-wave cl-art-dark" src="/figma/wave-dark.svg" alt="" width={640} height={150} />

      <section className="cl-ticker" aria-label="Today's doses">
        <div className="cl-ticker__head">
          <LabelPill ink>Today&rsquo;s doses</LabelPill>
          <span className="t-label-mono cl-muted cl-desktop-only">
            {v.taken} taken · {v.total - v.taken} to go
          </span>
          <LinkButton onClick={() => onAsk("Show today's full schedule")}>Full schedule</LinkButton>
        </div>
        <ul className="cl-ticker__chips">
          {v.doses.map((d) => (
            <li key={`${d.med.id}-${d.slot}`} className="cl-chip-dose">
              <Pill form={d.med.form} size={40} />
              <span className="cl-chip-dose__text">
                <span className="t-number-mono">{d.med.name}</span>
                <span className="t-body-s cl-muted">{d.status === "taken" && d.at ? clock(d.at) : d.time}</span>
              </span>
              <span className={`cl-chip-dose__status cl-status--${d.status}`}>
                {d.status === "taken" ? "✓ taken" : d.status === "skipped" ? "skipped" : "to do"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="cl-cards" aria-label="Summary">
        <article className="cl-card2">
          <LabelPill>Next dose</LabelPill>
          <div className="cl-card2__visual">
            {v.next.map((d) => (
              <div key={d.med.id} className="cl-medrow">
                <Pill form={d.med.form} size={36} />
                <span className="cl-medrow__name">{d.med.name}</span>
                <span className="t-number-mono cl-muted">{d.med.strengthText}</span>
              </div>
            ))}
          </div>
          <h2 className="cl-statement">
            {nextSlot
              ? `${SLOT_LABEL[nextSlot]} · ${v.next.length} dose${v.next.length === 1 ? "" : "s"} at ${v.slots.find((s) => s.slot === nextSlot)?.time}`
              : "All done for today."}
          </h2>
          <LinkButton onClick={() => onAsk("Show today's full schedule")}>Open schedule</LinkButton>
        </article>

        <article className="cl-card2">
          <LabelPill>Refills</LabelPill>
          <div className="cl-card2__visual">
            {v.refills.length > 0 && (
              <ul className="cl-refills">
                {v.refills.slice(0, 2).map((r) => (
                  <li key={r.med.id} className={r.due ? "cl-refills__due" : undefined}>
                    <Pill form={r.med.form} size={24} />
                    <span className="cl-medrow__name">{r.med.name}</span>
                    <span className="t-number-mono">{r.left} days</span>
                    {r.due && <span className="cl-tag t-label-mono">{r.med.refillStatus === "ordered" ? "Ordered" : "Due"}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <h2 className="cl-statement">
            {v.due.length === 0
              ? "No refills due."
              : v.due.length === 1
                ? `One refill due ${weekdayOf(v.due[0].runsOutOn)}.`
                : `${v.due.length} refills due soon.`}
          </h2>
          <LinkButton onClick={() => onAsk("Which refills are due?")}>{v.due.length ? "Mark ordered" : "See refills"}</LinkButton>
        </article>

        <article className="cl-card2 cl-card2--bars">
          <LabelPill>This week</LabelPill>
          <div className="cl-card2__visual">
            {v.week.due > 0 && (
              <p className="cl-bignum">
                <span className="t-number-display">
                  {v.week.taken}/{v.week.due}
                </span>
                <span className="t-body-m cl-muted"> doses taken</span>
              </p>
            )}
          </div>
          <span aria-hidden className="cl-bars" />
          <h2 className="cl-statement">
            {v.week.due === 0 ? "No days logged yet." : v.week.missed === 0 ? "None missed this week." : `${v.week.missed} missed this week.`}
          </h2>
          <LinkButton onClick={() => onAsk("Which doses were missed this week?")}>See which</LinkButton>
        </article>

        <article className="cl-card2">
          <LabelPill>Next visit</LabelPill>
          <div className="cl-card2__visual">
            {v.visit && (
              <p className="cl-visit t-number-mono">
                {"> "}
                {v.visit.doctor} · {v.visit.dateLabel}
              </p>
            )}
          </div>
          <h2 className="cl-statement">{v.visit ? `Prep for ${v.visit.doctor} in one tap.` : "Prep for the doctor in one tap."}</h2>
          <LinkButton onClick={() => onAsk(visitPrompt(v.visit?.doctor))}>Make visit brief</LinkButton>
        </article>
      </section>
    </>
  );
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
