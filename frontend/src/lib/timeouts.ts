// Every outside call has a time limit (API_CONTRACT §2.1). OpenUI Cloud calls are small; the model stream gets longer.
export const CLOUD_TIMEOUT_MS = 10_000;
export const CHAT_STREAM_TIMEOUT_MS = 90_000;

/** The browser's own cancel signal, plus a time limit. */
export function withTimeout(ms: number, signal?: AbortSignal): AbortSignal {
  const limit = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, limit]) : limit;
}
