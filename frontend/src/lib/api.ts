// The one client for our JSON routes. Every response is parsed against the contract schema.
// (/api/chat is a stream and goes through fetchLLM, not this client.)
import type { z } from "zod";
import { ApiErrorBody } from "./care/types.ts";

/** The server answered with an error body: show `message` as given (Gateway rule) and decide by `status`/`type`. */
export class ApiError extends Error {
  readonly name = "ApiError";
  readonly status: number;
  readonly type?: string;
  constructor(status: number, message: string, type?: string) {
    super(message);
    this.status = status;
    this.type = type;
  }
}

/** The server answered, but not in the shape the contract promises. The contract wins: report it, don't adapt. */
export class ContractError extends Error {
  readonly name = "ContractError";
  readonly url: string;
  readonly status: number;
  constructor(url: string, status: number, issues: string) {
    super(`Response from ${url} (${status}) doesn't match the API contract: ${issues}`);
    this.url = url;
    this.status = status;
  }
}

/** No answer at all (offline, DNS, aborted before a response). */
export class NetworkError extends Error {
  readonly name = "NetworkError";
}

export async function postJson<S extends z.ZodType>(url: string, body: unknown, schema: S, signal?: AbortSignal): Promise<z.infer<S>> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new NetworkError("Couldn't reach Porchlight. Check your connection and try again.");
  }

  return parseResponse(url, res, schema);
}

/** Checks a response against the contract. Split out so the dev mock goes through the same checks. */
export async function parseResponse<S extends z.ZodType>(url: string, res: Response, schema: S): Promise<z.infer<S>> {
  const json: unknown = await res.json().catch(() => undefined);
  if (!res.ok) {
    const err = ApiErrorBody.safeParse(json);
    if (!err.success) throw new ContractError(url, res.status, err.error.message);
    throw new ApiError(res.status, err.data.error.message, err.data.error.type);
  }
  const ok = schema.safeParse(json);
  if (!ok.success) {
    console.error(`[contract] ${url}`, ok.error.issues);
    throw new ContractError(url, res.status, ok.error.message);
  }
  return ok.data;
}
