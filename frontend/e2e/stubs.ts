import { readFileSync } from "node:fs";

import type { Page } from "@playwright/test";

export const TODAY = "2026-12-12";

import { EXTRACT_SCENARIOS } from "../src/lib/care/fixtures.ts";

// today-schedule: recorded once from the real /api/chat (Dec 13, "What does Dad need today?").
// discharge-review: hand-made in the same protocol; not yet checked against a real model answer.
const ANSWERS = {
  "today-schedule": readFileSync(`${__dirname}/fixtures/today-schedule.sse`, "utf8"), // Playwright loads specs as CommonJS
  "discharge-review": readFileSync(`${__dirname}/fixtures/discharge-review.sse`, "utf8"),
  "refill-alert": readFileSync(`${__dirname}/fixtures/refill-alert.sse`, "utf8"),
  "refill-alert-14": readFileSync(`${__dirname}/fixtures/refill-alert-14.sse`, "utf8"),
  "settings-morning": readFileSync(`${__dirname}/fixtures/settings-morning.sse`, "utf8"),
  "settings-invalid": readFileSync(`${__dirname}/fixtures/settings-invalid.sse`, "utf8"),
  "settings-empty": readFileSync(`${__dirname}/fixtures/settings-empty.sse`, "utf8"),
  "settings-lead": readFileSync(`${__dirname}/fixtures/settings-lead.sse`, "utf8"),
  "settings-same": readFileSync(`${__dirname}/fixtures/settings-same.sse`, "utf8"),
  "visit-brief": readFileSync(`${__dirname}/fixtures/visit-brief.sse`, "utf8"),
};

type Thread = { id: string; title: string; created_at: number };
type Opts = {
  chatError?: { status: number; message: string };
  threads?: Thread[];
  /** Stored items per conversation id, in the OpenUI Cloud item shape. */
  items?: Record<string, unknown[]>;
  fail?: { token?: boolean; list?: boolean; items?: boolean };
  /** Chat answers in order; the last one repeats. Default: today-schedule. */
  answers?: (keyof typeof ANSWERS)[];
  /** /api/discharge/extract responses in order (contract mocks); the last one repeats. */
  extract?: (keyof typeof EXTRACT_SCENARIOS)[];
  extractDelayMs?: number;
};

/**
 * Answers every outside call so tests never spend Gateway credits or write to OpenUI Cloud.
 * The chat answer replays a stream recorded from the real route, so the parser sees real protocol markers.
 */
export async function stubBackend(page: Page, opts: Opts = {}) {
  const chatBodies: Record<string, unknown>[] = [];
  const extractBodies: Record<string, unknown>[] = [];
  const pick = <T,>(list: T[] | undefined, n: number, fallback: T) => (list?.length ? list[Math.min(n, list.length - 1)] : fallback);
  const outside: string[] = [];
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));

  // The dev-only OpenUI Inspect overlay loads from a CDN and swallows Escape; production never ships it.
  await page.route("https://cdn.jsdelivr.net/**", (r) => r.abort());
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
    return r.fulfill({
      status: 200,
      headers: { "content-type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" },
      body: ANSWERS[pick(opts.answers, chatBodies.length - 1, "today-schedule")],
    });
  });
  await page.route("**/api/discharge/extract", async (r) => {
    extractBodies.push(r.request().postDataJSON());
    if (opts.extractDelayMs) await new Promise((res) => setTimeout(res, opts.extractDelayMs));
    const { status, body } = EXTRACT_SCENARIOS[pick(opts.extract, extractBodies.length - 1, "ok")];
    return r.fulfill({ status, json: body }).catch(() => {}); // the page may have cancelled it
  });
  return { chatBodies, extractBodies, outside };
}
