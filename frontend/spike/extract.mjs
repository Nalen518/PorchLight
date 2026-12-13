import { readFileSync as _r } from "node:fs";
for (const l of _r(".env", "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) { const m = l.match(/^([A-Z_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2]; }
// Spike CP0a: can the Gateway read a discharge photo/text into strict JSON? Not app code.
import { createOpenAI } from "@ai-sdk/openai";
import { generateObject, generateText } from "ai";
import { z } from "zod";
import { readFileSync } from "node:fs";

const openai = createOpenAI({ baseURL: "https://api.thesys.dev/v1", apiKey: process.env.THESYS_API_KEY });
const model = openai.chat(process.argv[3] || "google/gemini-4-hydrogen-free");
const Med = z.object({
  name: z.string().nullable(), strengthText: z.string().nullable(), instructionsText: z.string().nullable(),
  legible: z.boolean(), sourceQuote: z.string(),
});
const Res = z.object({ takeMeds: z.array(Med), stopMeds: z.array(Med), warnings: z.array(z.string()) });
const system = [
  "Extract medications from a hospital discharge sheet.",
  "Copy text exactly as written. Never guess or fill in a dose, strength, frequency, or name.",
  "If any field is unreadable or unclear, set that field to null and legible to false.",
  "Only list medications; ignore diet, activity, and appointments.",
  "Output JSON matching the schema and nothing else.",
].join("\n");
const mode = process.argv[2]; // "image-object" | "image-text" | "text-object"
const img = readFileSync("public/sample-discharge.jpg");
const content = mode.startsWith("image")
  ? [{ type: "text", text: "Discharge sheet photo:" }, { type: "file", data: img, mediaType: "image/jpeg" }]
  : [{ type: "text", text: readFileSync("spike/sample-discharge.txt", "utf8") }];
const t0 = Date.now();
try {
  let out;
  if (mode.endsWith("object")) {
    out = (await generateObject({ model, schema: Res, system, messages: [{ role: "user", content }] })).object;
  } else {
    const { text } = await generateText({ model, system: system + "\nSchema: {takeMeds:[{name,strengthText,instructionsText,legible,sourceQuote}],stopMeds:[same],warnings:[string]}", messages: [{ role: "user", content }] });

    out = Res.parse(JSON.parse(text.replace(/^```(json)?|```$/gm, "").trim()));
  }
  console.log(mode, "ms=" + (Date.now() - t0));
  for (const m of out.takeMeds) console.log(" TAKE", JSON.stringify([m.name, m.strengthText, m.instructionsText, m.legible]));
  for (const m of out.stopMeds) console.log(" STOP", JSON.stringify([m.name, m.strengthText, m.instructionsText, m.legible]));
  console.log(" warnings", JSON.stringify(out.warnings));
} catch (e) {
  console.log(mode, "FAILED ms=" + (Date.now() - t0), e?.name, String(e?.message).slice(0, 400));
  if (e?.responseBody) console.log(" body", String(e.responseBody).slice(0, 400));
}
