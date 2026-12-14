import { handleExtract } from "@/lib/care/extract-server";
import { openai } from "@/lib/gateway";
import { demoGate } from "@/lib/limits";
import { DEFAULT_MODEL } from "@/lib/models";
import { visitorId } from "@/lib/openui";
import { generateText } from "ai";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return handleExtract(req, {
    gate: async () => demoGate("extract", await visitorId()),
    generate: async ({ system, content, signal }) => {
      const { text } = await generateText({
        model: openai.chat(DEFAULT_MODEL),
        system,
        messages: [{ role: "user", content }],
        abortSignal: signal,
      });
      return text;
    },
  });
}
