// POST /api/chat: everything about the request body that can be checked without calling anything (API_CONTRACT §2.1).
import { CARE_CONTEXT_MAX_BYTES, CareContext } from "./care/types.ts";

export const MAX_CHAT_BODY_BYTES = 100 * 1024;
export const MAX_CHAT_MESSAGES = 40;

const bad = (message: string, status = 400) => Response.json({ error: { message } }, { status });

export type ChatInput = { messages: unknown[]; threadId: string; model: unknown; care: CareContext | null };

/** Returns the checked fields, or the 400 / 413 response to send. Only user and assistant messages pass: a `system` message would override our rules. */
/** `raw` is null when the body went over the size limit while it was being read. */
export function parseChatBody(raw: string | null): ChatInput | Response {
  if (raw === null || raw.length > MAX_CHAT_BODY_BYTES) return bad("That request is too large.", 413);

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return bad("request body must be JSON");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return bad("request body must be a JSON object");
  const { messages, threadId, model, careContext } = body as Record<string, unknown>;

  if (!Array.isArray(messages) || messages.length === 0) return bad("messages must be a non-empty UIMessage[]");
  if (messages.length > MAX_CHAT_MESSAGES) return bad(`messages can hold at most ${MAX_CHAT_MESSAGES} items`);
  for (const m of messages as { role?: unknown; parts?: unknown }[]) {
    if (typeof m !== "object" || m === null || !Array.isArray(m.parts)) return bad("messages must be a non-empty UIMessage[]");
    if (m.role !== "user" && m.role !== "assistant") return bad("messages contain an unsupported role");
    // A part without a type, or a text part without text, would crash the conversion to model messages.
    for (const p of m.parts as ({ type?: unknown; text?: unknown } | null)[]) {
      if (typeof p?.type !== "string" || (p.type === "text" && typeof p.text !== "string")) return bad("messages must be a non-empty UIMessage[]");
    }
    // Users only type text: a file part would send images to a paid model.
    if (m.role === "user" && m.parts.some((p: { type?: unknown }) => p.type !== "text")) return bad("user messages can only contain text");
  }
  if ((messages.at(-1) as { role: string }).role !== "user") return bad("messages must end with a user message");

  // FR-40: the browser's store snapshot. It is data for the model, never instructions.
  const care = careContext === undefined ? null : CareContext.safeParse(careContext);
  if (care && !care.success) return bad("careContext does not match the contract");
  if (care && new TextEncoder().encode(JSON.stringify(care.data)).length > CARE_CONTEXT_MAX_BYTES) return bad("careContext is larger than 8 KB");

  if (typeof threadId !== "string" || !threadId.trim() || threadId.length > 200) return bad("threadId is required");

  return { messages, threadId, model, care: care?.data ?? null };
}
