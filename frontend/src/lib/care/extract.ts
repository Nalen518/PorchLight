// Client for POST /api/discharge/extract (API_CONTRACT §2.2).
import { parseResponse, postJson } from "../api.ts";
import { ExtractResponse, type ExtractRequest } from "./types.ts";

const URL_PATH = "/api/discharge/extract";

export async function extractDischarge(req: ExtractRequest, signal?: AbortSignal): Promise<ExtractResponse> {
  // Dev only: `?mock=<scenario>` (see fixtures.ts) answers from the contract mocks until the route exists.
  // The literal NODE_ENV check lets the production build drop this branch and the fixtures with it.
  if (process.env.NODE_ENV === "development") {
    const name = new URLSearchParams(window.location.search).get("mock");
    if (name) {
      const { EXTRACT_SCENARIOS } = await import("./fixtures.ts");
      const mock = EXTRACT_SCENARIOS[name as keyof typeof EXTRACT_SCENARIOS];
      if (mock) {
        await new Promise((r) => setTimeout(r, 800));
        signal?.throwIfAborted();
        return parseResponse(URL_PATH, new Response(JSON.stringify(mock.body), { status: mock.status }), ExtractResponse);
      }
    }
  }
  return postJson(URL_PATH, req, ExtractResponse, signal);
}
