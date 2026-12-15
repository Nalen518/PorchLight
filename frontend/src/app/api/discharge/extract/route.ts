import { handleExtract } from "@/lib/care/extract-server";
import { gateway } from "@/lib/gateway";
import { demoGate } from "@/lib/limits";
import { clientIp } from "@/lib/security-log";
import { DEFAULT_MODEL } from "@/lib/models";
import { visitorId } from "@/lib/openui";
import { generateText } from "ai";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return handleExtract(req, {
    gate: async () => demoGate("extract", { visitor: await visitorId(), ip: clientIp(req) }),
    generate: async ({ system, content, signal }) => {
      const { text } = await generateText({
        model: gateway().chat(DEFAULT_MODEL),
        system,
        messages: [{ role: "user", content }],
        abortSignal: signal,
        maxRetries: 0, // one Gateway call per request (contract §2.2, NFR-9)
      });
      return text;
    },
  });
}
