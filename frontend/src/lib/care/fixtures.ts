// Mock responses for /api/discharge/extract, one per contract scenario (§2.2, §2.6).
// fixtures.test.ts parses every one with the same schemas the client uses.
import type { ExtractResponse } from "./types.ts";

/** What a correct extraction of SAMPLE_DISCHARGE_TEXT looks like. */
export const SAMPLE_EXTRACT: ExtractResponse = {
  takeMeds: [
    { name: "Metformin", strengthText: "500 mg", instructionsText: "twice daily", legible: true, sourceQuote: "Metformin 500 mg twice daily" },
    { name: "Furosemide", strengthText: "20 mg", instructionsText: "every morning", legible: true, sourceQuote: "Furosemide 20 mg every morning (NEW)" },
    { name: "Lisinopril", strengthText: "10 mg", instructionsText: "daily", legible: true, sourceQuote: "Lisinopril 10 mg daily (was 5 mg)" },
    { name: "Omeprazole", strengthText: "20 mg", instructionsText: "evening", legible: true, sourceQuote: "Omeprazole 20 mg evening" },
    { name: "Atorvastatin", strengthText: "40 mg", instructionsText: "bedtime", legible: true, sourceQuote: "Atorvastatin 40 mg bedtime" },
  ],
  stopMeds: [{ name: "Ibuprofen", strengthText: null, instructionsText: null, legible: true, sourceQuote: "STOP Ibuprofen" }],
  warnings: [],
};

/** A blurred photo: the dose couldn't be read. */
export const ILLEGIBLE_EXTRACT: ExtractResponse = {
  ...SAMPLE_EXTRACT,
  takeMeds: SAMPLE_EXTRACT.takeMeds.map((m) =>
    m.name === "Atorvastatin" ? { ...m, strengthText: null, legible: false } : m,
  ),
  warnings: ["Line 8 is blurred"],
};

export const EXTRACT_SCENARIOS = {
  ok: { status: 200, body: SAMPLE_EXTRACT },
  illegible: { status: 200, body: ILLEGIBLE_EXTRACT },
  badRequest: { status: 400, body: { error: { message: "Paste at least 20 characters of the sheet." } } },
  tooLarge: { status: 413, body: { error: { message: "That photo is over 4 MB." } } },
  badType: { status: 415, body: { error: { message: "Use a JPEG, PNG or WebP photo." } } },
  nothingFound: { status: 422, body: { error: { message: "No medications found. Try a clearer photo or paste the text." } } },
  dailyLimit: { status: 429, body: { error: { message: "Daily demo limit reached. Try tomorrow.", type: "demo_limit" } } },
  gateway: { status: 502, body: { error: { message: "Couldn't read the sheet. Try again." } } },
  paused: { status: 503, body: { error: { message: "Demo paused" } } },
} as const;
