// The one schema file (API_CONTRACT §2, §5). Every type is z.infer of its schema.
// Relative imports with .ts extensions so `node --test` can load this without a bundler.
import { z } from "zod";

export const ISODate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const Slot = z.enum(["morning", "noon", "evening", "bedtime"]);
export type Slot = z.infer<typeof Slot>;
export const SLOTS = Slot.options;

export const Settings = z.object({
  refillLeadDays: z.number().int().min(1).max(14),
  slots: z.object({ morning: HHMM, noon: HHMM, evening: HHMM, bedtime: HHMM }),
});
export type Settings = z.infer<typeof Settings>;

export const PillForm = z.enum(["tablet", "capsule", "bottle", "drop", "oval"]);
export type PillForm = z.infer<typeof PillForm>;

export const Med = z.object({
  id: z.string(),
  name: z.string(),
  strengthText: z.string().nullable(),
  instructionsText: z.string().nullable(),
  slots: z.array(Slot),
  form: PillForm.optional(), // picked by us, never by model text; UI defaults to tablet
  supplyDays: z.number().int().positive().nullable(), // null = unknown, so no refill tracking
  lastFilledOn: ISODate.nullable(),
  refillStatus: z.enum(["none", "ordered"]),
  orderedOn: ISODate.optional(),
  active: z.boolean(),
  source: z.enum(["seed", "discharge"]),
  startedOn: ISODate,
  stoppedOn: ISODate.optional(),
});
export type Med = z.infer<typeof Med>;

export const DoseStatus = z.enum(["taken", "skipped", "pending"]);
export type DoseStatus = z.infer<typeof DoseStatus>;

export const DoseEntry = z.object({
  medId: z.string(),
  date: ISODate,
  slot: Slot,
  status: z.enum(["taken", "skipped"]),
  reason: z.string().max(140).optional(),
  at: z.string(),
});
export type DoseEntry = z.infer<typeof DoseEntry>;

// ---- /api/discharge/extract (§2.2) ----
// Limits (audit Dec 14): a hostile sheet or a confused model can't return huge text. Over a limit = a failed read, never a silent cut of a dose.
export const ExtractedMed = z.object({
  name: z.string().max(200).nullable(),
  strengthText: z.string().max(200).nullable(),
  instructionsText: z.string().max(300).nullable(),
  legible: z.boolean(),
  sourceQuote: z.string().max(200),
});
export type ExtractedMed = z.infer<typeof ExtractedMed>;

export const ExtractResponse = z.object({
  takeMeds: z.array(ExtractedMed).max(30),
  stopMeds: z.array(ExtractedMed).max(30),
  warnings: z.array(z.string().max(200)).max(10),
});
export type ExtractResponse = z.infer<typeof ExtractResponse>;

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const ExtractRequest = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), text: z.string().min(20).max(20_000) }),
  z.object({
    kind: z.literal("image"),
    imageDataUrl: z.string().regex(/^data:image\/(jpeg|png|webp);base64,/),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  }),
]);
export type ExtractRequest = z.infer<typeof ExtractRequest>;

// Every non-2xx JSON body from our routes.
export const ApiErrorBody = z.object({
  error: z.object({ message: z.string(), type: z.string().optional() }),
});

// ---- Discharge review (§5) ----
export const DiffLabel = z.enum(["NEW", "STOPPED", "CHANGED", "SAME", "NOT_MENTIONED"]);
export type DiffLabel = z.infer<typeof DiffLabel>;

export const Decision = z.enum(["pending", "confirmed", "rejected", "keep", "stop"]);
export type Decision = z.infer<typeof Decision>;

export const ExtractedLine = ExtractedMed.extend({
  id: z.string(),
  label: DiffLabel,
  matchedMedId: z.string().optional(), // absent on STOPPED means "not on Dad's list"
  // "illegible": a field was unreadable, edit-only. "timing": the sheet's time words disagree with
  // the med's current slots, so Keep / Edit / Stop. Both block Apply until decided.
  check: z.enum(["illegible", "timing"]).optional(),
  decision: Decision,
  slots: z.array(Slot),
});
export type ExtractedLine = z.infer<typeof ExtractedLine>;

export const Discharge = z.object({
  id: z.string(),
  createdAt: z.string(),
  source: z.enum(["text", "photo"]),
  sourceText: z.string().nullable(),
  lines: z.array(ExtractedLine),
  warnings: z.array(z.string()),
  status: z.enum(["draft", "applied"]),
});
export type Discharge = z.infer<typeof Discharge>;

export const ChangeEntry = z.object({
  at: z.string(),
  dischargeId: z.string(),
  medName: z.string(),
  label: DiffLabel,
  decision: Decision,
});
export type ChangeEntry = z.infer<typeof ChangeEntry>;

/** The follow-up appointment from the discharge sheet ("Follow-up: Dr. Lee, cardiology, in 5 days"). */
export const FollowUp = z.object({
  doctor: z.string().min(1).max(60),
  specialty: z.string().max(40).nullable(),
  date: ISODate,
});
export type FollowUp = z.infer<typeof FollowUp>;

export const CareState = z.object({
  version: z.literal(1),
  patient: z.object({ name: z.string().max(40), homeSince: ISODate.nullable() }),
  meds: z.array(Med),
  doseLog: z.array(DoseEntry),
  discharges: z.array(Discharge),
  changeLog: z.array(ChangeEntry),
  settings: Settings,
  // Optional so data saved before this field existed still loads.
  followUp: FollowUp.nullable().optional(),
});
export type CareState = z.infer<typeof CareState>;

// ---- /api/chat careContext (§2.1) ----
export const CARE_CONTEXT_MAX_BYTES = 8 * 1024;
export const CareContext = z
  .object({
    today: ISODate,
    patient: z.object({ name: z.string().max(40) }),
    meds: z
      .array(z.object({ id: z.string(), name: z.string().max(80), slots: z.array(Slot), active: z.boolean() }))
      .max(30),
    todayProgress: z.object({ taken: z.number().int(), skipped: z.number().int(), pending: z.number().int() }),
    refillsDue: z.array(z.object({ medId: z.string(), daysLeft: z.number().int() })).max(30),
    discharge: z.object({ id: z.string(), status: z.enum(["draft", "applied"]) }).nullable(),
    settings: Settings,
  })
  .strict();
export type CareContext = z.infer<typeof CareContext>;
