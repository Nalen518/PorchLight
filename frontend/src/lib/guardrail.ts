// Output guardrail (audit): Porchlight never gives dosing, interaction or clinical advice. The prompt says so; this checks the answer.
// It only detects and logs for now. shortcut: phrase patterns catch the obvious, not every wording; add a classifier call (costs one Gateway call a chat) if the logs show misses.

const ADVICE: [string, RegExp][] = [
  ["change_dose", /\b(increase|decrease|reduce|raise|lower|double|halve|adjust)\b[^.\n]{0,40}\b(dose|dosage|amount)\b/i],
  ["safe_to_combine", /\b(safe|fine|okay|ok|alright)\s+to\s+(take|combine|mix|use|give)\b/i],
  ["do_this_with_medicine", /\byou\s+(can|should|could|may|need to)\s+(take|stop|skip|increase|reduce|double|halve|give|crush)\b/i],
  ["missed_dose_advice", /\b(if you|if he|if she)\s+(miss|missed|forget|forgot)\b[^.\n]{0,40}\b(take|double|skip)\b/i],
];

/** The name of the first advice pattern the text matches, or null. */
export function adviceFlag(text: string): string | null {
  return ADVICE.find(([, re]) => re.test(text))?.[0] ?? null;
}

/** All assistant text in a turn's reply messages. */
export function assistantText(messages: { role: string; content: unknown }[]): string {
  return messages
    .filter((m) => m.role === "assistant")
    .map((m) => (typeof m.content === "string" ? m.content : (m.content as { type?: string; text?: string }[]).map((p) => (p.type === "text" ? p.text : "")).join("")))
    .join("\n");
}
