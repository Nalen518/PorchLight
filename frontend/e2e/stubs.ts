import type { Page } from "@playwright/test";

export const TODAY = "2026-12-12";

type Thread = { id: string; title: string; created_at: number };
type Opts = {
  answer?: string;
  chatError?: { status: number; message: string };
  threads?: Thread[];
  /** Stored items per conversation id, in the OpenUI Cloud item shape. */
  items?: Record<string, unknown[]>;
  fail?: { token?: boolean; list?: boolean; items?: boolean };
};

/**
 * Answers every outside call so tests never spend Gateway credits or write to OpenUI Cloud.
 * shortcut: the chat stream is hand-written in the AI SDK UI-message format, not recorded from the real route;
 * replace it with a recorded body once one real call is approved.
 */
export async function stubBackend(page: Page, opts: Opts = {}) {
  const chatBodies: Record<string, unknown>[] = [];
  const outside: string[] = [];
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));

  await page.route("**/api/frontend-token", (r) => {
    outside.push("token");
    if (opts.fail?.token) return r.fulfill({ status: 500, json: { error: { message: "mint failed" } } });
    return r.fulfill({ json: { token: "fct_test", expires_at: Math.floor(Date.now() / 1000) + 3600 } });
  });
  await page.route("https://api.thesys.dev/**", (r) => {
    const url = new URL(r.request().url());
    outside.push(`${r.request().method()} ${url.pathname}`);
    if (url.pathname === "/v1/conversations" && r.request().method() === "POST") {
      const { title } = r.request().postDataJSON();
      return r.fulfill({ json: { id: "conv_test", title, created_at: Math.floor(Date.now() / 1000) } });
    }
    if (url.pathname === "/v1/conversations") {
      if (opts.fail?.list) return r.fulfill({ status: 503, json: { error: { message: "unavailable" } } });
      return r.fulfill({ json: { data: opts.threads ?? [], has_more: false } });
    }
    const items = url.pathname.match(/^\/v1\/conversations\/([^/]+)\/items$/);
    if (items) {
      if (opts.fail?.items) return r.fulfill({ status: 503, json: { error: { message: "unavailable" } } });
      return r.fulfill({ json: { data: opts.items?.[decodeURIComponent(items[1])] ?? [], has_more: false } });
    }
    return r.fulfill({ status: 404, json: { error: { message: `unstubbed ${url.pathname}` } } });
  });
  await page.route("**/api/chat", (r) => {
    chatBodies.push(r.request().postDataJSON());
    if (opts.chatError) return r.fulfill({ status: opts.chatError.status, json: { error: { message: opts.chatError.message } } });
    const text = opts.answer ?? 'root = Col([t])\nt = Text("Metformin and Omeprazole are next, at 08:00.")';
    const events = [
      { type: "start", messageId: "msg_test" },
      { type: "text-start", id: "t1" },
      { type: "text-delta", id: "t1", delta: text },
      { type: "text-end", id: "t1" },
      { type: "finish" },
    ];
    return r.fulfill({
      status: 200,
      headers: { "content-type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" },
      body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("") + "data: [DONE]\n\n",
    });
  });
  return { chatBodies, outside };
}
