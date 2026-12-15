// POST /api/discharge/extract (API_CONTRACT §2.2). The Gateway call and the limiter are passed in, so every status code can be tested without them.
import { readCapped } from "../read-capped.ts";
import { clientIp, logSecurity } from "../security-log.ts";
import { ApiErrorBody, ExtractRequest, ExtractResponse, MAX_IMAGE_BYTES } from "./types.ts";

export const EXTRACT_TIMEOUT_MS = 45_000;
// A 4 MB photo is about 5.6 MB of base64; anything past this is refused before it is parsed.
const MAX_BODY_BYTES = 6 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Fixed, and never mixed with the sheet's text (contract rules 1-4).
export const EXTRACT_SYSTEM = [
  "Extract medications from a hospital discharge sheet.",
  "Copy text exactly as written. Never guess or fill in a dose, strength, frequency or name.",
  "Leave out notes that only describe the change, such as \"(NEW)\" or \"(was 5 mg)\": they are not part of the instructions. Keep everything else exactly as written.",
  "If anything is unclear, set that field to null and legible to false.",
  "Only list medications. Ignore diet advice, activity notes and appointments.",
  "Output JSON matching the schema, and nothing else:",
  '{"takeMeds":[{"name":string|null,"strengthText":string|null,"instructionsText":string|null,"legible":boolean,"sourceQuote":string}],"stopMeds":[same],"warnings":[string]}',
  "takeMeds are medications the sheet says to take; stopMeds are the ones it says to stop. sourceQuote is the line the medication came from.",
].join("\n");

export type ExtractContent = { type: "text"; text: string } | { type: "file"; data: string; mediaType: string };
export type ExtractDeps = {
  /** The daily limit and kill switch: a ready 429 / 503 response, or null to go ahead. */
  gate: () => Response | null | Promise<Response | null>;
  /** One Gateway call. Returns the model's raw text. */
  /** Only for tests. */
  timeoutMs?: number;
  generate: (input: { system: string; content: ExtractContent[]; signal: AbortSignal }) => Promise<string>;
};

const fail = (status: number, message: string, type?: string) =>
  Response.json(ApiErrorBody.parse({ error: { message, ...(type ? { type } : {}) } }), { status });

export async function handleExtract(req: Request, deps: ExtractDeps): Promise<Response> {
  const started = Date.now();
  const res = await run(req, deps);
  console.info(`[extract] ${res.status} ${Date.now() - started}ms`); // status and time only: never the sheet
  if (res.status === 502) logSecurity("gateway_failed", { route: "extract" });
  else if (res.status >= 400 && ![422, 429, 503].includes(res.status)) logSecurity("request_rejected", { route: "extract", status: res.status, ip: clientIp(req) });
  return res;
}

async function run(req: Request, deps: ExtractDeps): Promise<Response> {
  const raw = await readCapped(req, MAX_BODY_BYTES);
  if (raw === null) return fail(413, "That photo is over 4 MB.");

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, "That request isn't valid.");
  }
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;

  const content: ExtractContent[] = [];
  let sheetText: string | null = null; // pasted text only: a photo has nothing to check a quote against
  if (b.kind === "image") {
    const url = typeof b.imageDataUrl === "string" ? b.imageDataUrl : "";
    const dataUrlType = /^data:(image\/[a-z0-9.+-]+);base64,/i.exec(url)?.[1]?.toLowerCase();
    if (!IMAGE_TYPES.includes(String(b.mimeType)) || (dataUrlType && !IMAGE_TYPES.includes(dataUrlType))) {
      return fail(415, "Use a JPEG, PNG or WebP photo.");
    }
    if (!dataUrlType) return fail(400, "That request isn't valid.");
    const payload = url.slice(url.indexOf(",") + 1);
    const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
    if ((payload.length * 3) / 4 - padding > MAX_IMAGE_BYTES) return fail(413, "That photo is over 4 MB.");
    if (dataUrlType !== b.mimeType || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) return fail(400, "That request isn't valid.");
    if (!hasImageSignature(payload, dataUrlType)) return fail(415, "Use a JPEG, PNG or WebP photo.");
    // Checked above; parse so the type narrows and nothing unexpected slips through.
    if (!ExtractRequest.safeParse(body).success) return fail(400, "That request isn't valid.");
    content.push({ type: "text", text: "Discharge sheet photo:" }, { type: "file", data: payload, mediaType: dataUrlType });
  } else {
    const parsed = ExtractRequest.safeParse(body);
    if (!parsed.success || parsed.data.kind !== "text") {
      const t = b.kind === "text" ? b.text : undefined;
      if (typeof t === "string" && t.length < 20) return fail(400, "Paste at least 20 characters of the sheet.");
      if (typeof t === "string") return fail(400, "That text is too long. Keep it under 20,000 characters.");
      return fail(400, "That request isn't valid.");
    }
    content.push({ type: "text", text: "Discharge sheet text:\n" + parsed.data.text });
    sheetText = parsed.data.text;
  }

  const blocked = await deps.gate();
  if (blocked) return blocked;

  const signal = AbortSignal.any([req.signal, AbortSignal.timeout(deps.timeoutMs ?? EXTRACT_TIMEOUT_MS)]);
  let text: string;
  try {
    text = await deps.generate({ system: EXTRACT_SYSTEM, content, signal });
  } catch (error) {
    return gatewayFailure(error, signal);
  }

  let result: ExtractResponse;
  try {
    result = ExtractResponse.parse(normalise(JSON.parse(text.replace(/^```(json)?|```$/gm, "").trim())));
  } catch {
    return fail(502, "Couldn't read the sheet. Try again.");
  }
  if (sheetText !== null) result = flagUnmatched(result, sheetText);
  if (result.takeMeds.length === 0 && result.stopMeds.length === 0) {
    return fail(422, "No medications found. Try a clearer photo or paste the text.");
  }
  return Response.json(result);
}

/** The Gateway's own message and type are passed on as given [AGENTS.md]; anything else is a generic 502. */
function gatewayFailure(error: unknown, signal: AbortSignal): Response {
  const generic = "Couldn't read the sheet. Try again.";
  if (signal.aborted) return fail(502, generic);
  const e = error as { message?: unknown; data?: { error?: { message?: unknown; type?: unknown } } };
  const message = e?.data?.error?.message ?? (e?.data ? e.message : undefined);
  const type = e?.data?.error?.type;
  console.error("[extract] gateway failed:", (error as Error)?.message);
  return typeof message === "string" && message
    ? fail(502, message, typeof type === "string" ? type : undefined)
    : fail(502, generic);
}

/**
 * Guardrail: every line must come from the sheet. If its quote isn't in the pasted text, or the name isn't in the quote,
 * the model made it up or reworded it: keep the line but mark it "? check", so the caregiver has to look at it.
 */
function flagUnmatched(res: ExtractResponse, sheet: string): ExtractResponse {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const text = norm(sheet);
  let flagged = 0;
  const check = (m: ExtractResponse["takeMeds"][number]) => {
    const quote = norm(m.sourceQuote);
    if (m.legible && quote && text.includes(quote) && (!m.name || quote.includes(norm(m.name)))) return m;
    if (!m.legible) return m;
    flagged++;
    return { ...m, legible: false };
  };
  const out = { ...res, takeMeds: res.takeMeds.map(check), stopMeds: res.stopMeds.map(check) };
  if (flagged) logSecurity("guardrail_flag", { route: "extract", rule: "unmatched_line", lines: flagged });
  if (flagged) out.warnings = [...out.warnings, "Some lines couldn't be matched to the sheet. Check them closely."].slice(0, 10);
  return out;
}

/** sourceQuote is capped at 200 characters by the contract: cut it, never guess it. */
function normalise(json: unknown): unknown {
  const cut = (list: unknown) =>
    Array.isArray(list)
      ? list.map((m) => (m && typeof m.sourceQuote === "string" ? { ...m, sourceQuote: m.sourceQuote.slice(0, 200) } : m))
      : list;
  const o = json as { takeMeds?: unknown; stopMeds?: unknown };
  return { ...o, takeMeds: cut(o?.takeMeds), stopMeds: cut(o?.stopMeds) };
}

function hasImageSignature(base64: string, type: string): boolean {
  const head = Buffer.from(base64.slice(0, 24), "base64");
  if (type === "image/jpeg") return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  if (type === "image/png") return head.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  return head.subarray(0, 4).toString("latin1") === "RIFF" && head.subarray(8, 12).toString("latin1") === "WEBP";
}
