import { createOpenAI } from "@ai-sdk/openai";
import { requiredEnv } from "./env";

/** The OpenUI Gateway client, shared by /api/chat and /api/discharge/extract. */
export const openai = createOpenAI({ baseURL: "https://api.thesys.dev/v1", apiKey: requiredEnv("THESYS_API_KEY") });
