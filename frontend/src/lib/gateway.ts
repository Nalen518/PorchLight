import { createOpenAI } from "@ai-sdk/openai";
import { requiredEnv } from "./env";

let client: ReturnType<typeof createOpenAI> | undefined;

/** The OpenUI Gateway client, shared by /api/chat and /api/discharge/extract. Made on first use, so a build without secrets (the Vercel front door) still works; instrumentation.ts guards startup. */
export const gateway = () => (client ??= createOpenAI({ baseURL: "https://api.thesys.dev/v1", apiKey: requiredEnv("THESYS_API_KEY") }));
