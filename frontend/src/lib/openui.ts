import { OpenUIApiError, OpenUIClient } from "@openuidev/server";
import { cookies } from "next/headers";
import { CLOUD_TIMEOUT_MS, withTimeout } from "./timeouts";

const VISITOR_COOKIE = "cl_vid";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * API_CONTRACT §2.3 / FR-45: an anonymous id per browser, so visitors never see each other's threads.
 * It comes only from our own httpOnly cookie, never from the request body. Anything that isn't one of
 * our UUIDs is replaced with a fresh one.
 */
export async function visitorId(): Promise<string> {
  const jar = await cookies();
  const id = jar.get(VISITOR_COOKIE)?.value;
  if (id && UUID.test(id)) return id;
  const fresh = crypto.randomUUID();
  jar.set(VISITOR_COOKIE, fresh, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return fresh;
}

/** Reads THESYS_API_KEY. APP_ID keeps this app's threads apart from other apps on the same key. */
export const openui = new OpenUIClient({ appId: process.env.APP_ID || undefined });

/** Whether the thread is this visitor's. The thread id comes from the browser, so check before using it. */
export async function ownsThread(threadId: string, signal?: AbortSignal): Promise<boolean> {
  const userId = await visitorId();
  try {
    return (await openui.conversations.get(threadId, { signal: withTimeout(CLOUD_TIMEOUT_MS, signal) })).userId === userId;
  } catch (error) {
    if (error instanceof OpenUIApiError && error.status === 404) return false;
    throw error;
  }
}
