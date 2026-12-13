import type { CSSProperties, ReactNode } from "react";

import type { Med } from "@/lib/care/types";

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
