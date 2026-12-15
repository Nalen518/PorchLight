import type { CSSProperties, ReactNode } from "react";

import type { Med } from "@/lib/care/types";

/** The Porchlight mark (same drawing as public/porchlight/logo.svg). Inline, so the outline takes the text colour in both themes and the mint stays mint. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 28 28" fill="none" className="cl-logo">
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 3v3" />
        <path d="M8.5 10.5 14 6l5.5 4.5z" />
        <rect x="10" y="10.5" width="8" height="10" rx="1.5" />
        <path d="M11.5 23.5h5" />
      </g>
      <circle cx="14" cy="15.5" r="2.25" fill="#7CF2C4" />
      <path d="M4.5 15.5H7M21 15.5h2.5M5.5 21.5 7.5 20M22.5 21.5 20.5 20" stroke="#7CF2C4" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Figma icon files used as a mask so they take the text colour in both themes. */
export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <span
      aria-hidden
      className="cl-ico"
      style={{ "--i": `url(/figma/${name}.svg)`, width: size, height: size } as CSSProperties}
    />
  );
}

// PillCharacter: shape follows the med's form; bottle and drop have no character yet, so they use the tablet.
const SHAPE: Record<string, string> = { capsule: "capsule", oval: "oval" };
export function Pill({ form, size = 48, dim }: { form: Med["form"]; size?: number; dim?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element -- static pixel art, no optimisation wanted
  return <img src={`/figma/pill-${SHAPE[form ?? ""] ?? "tablet"}.svg`} alt="" width={size} height={size} className={dim ? "cl-dim" : undefined} />;
}

export function LabelPill({ children, ink }: { children: ReactNode; ink?: boolean }) {
  return <span className={`cl-label t-label-mono${ink ? " cl-label--ink" : ""}`}>{children}</span>;
}
