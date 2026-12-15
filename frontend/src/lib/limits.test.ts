import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { demoGate } from "./limits.ts";

afterEach(() => {
  delete process.env.DEMO_LOCKED;
});

// Each test uses its own day, so the in-memory counts start empty.
const day = (d: number) => new Date(Date.UTC(2026, 0, d, 12));
const who = (visitor: string, ip = `ip-${visitor}`) => ({ visitor, ip });

test("a visitor gets 30 chats a day, then the contract's 429", async () => {
  for (let i = 0; i < 30; i++) assert.equal(demoGate("chat", who("a"), day(1)), null);
  const res = demoGate("chat", who("a"), day(1));
  assert.equal(res?.status, 429);
  assert.deepEqual(await res?.json(), { error: { message: "Daily demo limit reached. Try tomorrow.", type: "demo_limit" } });
  assert.equal(demoGate("chat", who("b"), day(1)), null, "another visitor is not blocked");
  assert.equal(demoGate("extract", who("a"), day(1)), null, "routes count separately");
});

test("dropping the cookie does not help: the IP limit (60 chats) still applies", () => {
  for (let i = 0; i < 60; i++) assert.equal(demoGate("chat", { visitor: `fresh-${i}`, ip: "1.2.3.4" }, day(7)), null);
  assert.equal(demoGate("chat", { visitor: "fresh-61", ip: "1.2.3.4" }, day(7))?.status, 429);
  assert.equal(demoGate("chat", { visitor: "x", ip: "5.6.7.8" }, day(7)), null, "another IP is fine");
});

test("the app-wide cap stops new visitors too (100 chats, 30 extracts)", () => {
  for (let i = 0; i < 100; i++) assert.equal(demoGate("chat", who(`v${i}`), day(2)), null);
  assert.equal(demoGate("chat", who("fresh-cookie"), day(2))?.status, 429);
  for (let i = 0; i < 30; i++) assert.equal(demoGate("extract", who(`v${i}`), day(2)), null);
  assert.equal(demoGate("extract", who("fresh-cookie"), day(2))?.status, 429);
});

test("a visitor gets 10 extracts a day", () => {
  for (let i = 0; i < 10; i++) assert.equal(demoGate("extract", who("a"), day(3)), null);
  assert.equal(demoGate("extract", who("a"), day(3))?.status, 429);
});

test("the token route is limited too (300 a day per IP)", () => {
  for (let i = 0; i < 300; i++) assert.equal(demoGate("token", { visitor: `t${i}`, ip: "9.9.9.9" }, day(8)), null);
  assert.equal(demoGate("token", { visitor: "t-new", ip: "9.9.9.9" }, day(8))?.status, 429);
});

test("counts reset the next day", () => {
  for (let i = 0; i < 30; i++) demoGate("chat", who("a"), day(4));
  assert.equal(demoGate("chat", who("a"), day(4))?.status, 429);
  assert.equal(demoGate("chat", who("a"), day(5)), null);
});

test("DEMO_LOCKED=1 returns 503 Demo paused for the model routes, but history tokens keep working", async () => {
  process.env.DEMO_LOCKED = "1";
  const res = demoGate("chat", who("a"), day(6));
  assert.equal(res?.status, 503);
  assert.deepEqual(await res?.json(), { error: { message: "Demo paused" } });
  assert.equal(demoGate("extract", who("a"), day(6))?.status, 503);
  assert.equal(demoGate("token", who("a"), day(6)), null);
  delete process.env.DEMO_LOCKED;
  for (let i = 0; i < 30; i++) assert.equal(demoGate("chat", who("a"), day(6)), null, "a locked call counts nothing");
});
