import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { demoGate } from "./limits.ts";

afterEach(() => {
  delete process.env.DEMO_LOCKED;
});

// Each test uses its own day, so the in-memory counts start empty.
const day = (d: number) => new Date(Date.UTC(2026, 0, d, 12));

test("a visitor gets 30 chats a day, then the contract's 429", async () => {
  for (let i = 0; i < 30; i++) assert.equal(demoGate("chat", "a", day(1)), null);
  const res = demoGate("chat", "a", day(1));
  assert.equal(res?.status, 429);
  assert.deepEqual(await res?.json(), { error: { message: "Daily demo limit reached. Try tomorrow.", type: "demo_limit" } });
  assert.equal(demoGate("chat", "b", day(1)), null, "another visitor is not blocked");
  assert.equal(demoGate("extract", "a", day(1)), null, "routes count separately");
});

test("the app-wide cap stops new visitors too (100 chats, 30 extracts)", () => {
  for (let i = 0; i < 100; i++) assert.equal(demoGate("chat", `v${i}`, day(2)), null);
  assert.equal(demoGate("chat", "fresh-cookie", day(2))?.status, 429);
  for (let i = 0; i < 30; i++) assert.equal(demoGate("extract", `v${i}`, day(2)), null);
  assert.equal(demoGate("extract", "fresh-cookie", day(2))?.status, 429);
});

test("a visitor gets 10 extracts a day", () => {
  for (let i = 0; i < 10; i++) assert.equal(demoGate("extract", "a", day(3)), null);
  assert.equal(demoGate("extract", "a", day(3))?.status, 429);
});

test("counts reset the next day", () => {
  for (let i = 0; i < 30; i++) demoGate("chat", "a", day(4));
  assert.equal(demoGate("chat", "a", day(4))?.status, 429);
  assert.equal(demoGate("chat", "a", day(5)), null);
});

test("DEMO_LOCKED=1 returns 503 Demo paused and counts nothing", async () => {
  process.env.DEMO_LOCKED = "1";
  const res = demoGate("chat", "a", day(6));
  assert.equal(res?.status, 503);
  assert.deepEqual(await res?.json(), { error: { message: "Demo paused" } });
  delete process.env.DEMO_LOCKED;
  for (let i = 0; i < 30; i++) assert.equal(demoGate("chat", "a", day(6)), null);
});
