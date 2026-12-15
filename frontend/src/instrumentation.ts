import { requiredEnv } from "./lib/env.ts";

// API_CONTRACT §2.6: the server refuses to start when a required setting is missing.
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.API_ORIGIN) return; // the Vercel front door only forwards /api/* and holds no secrets
  requiredEnv("THESYS_API_KEY");
  requiredEnv("APP_ID");
}
