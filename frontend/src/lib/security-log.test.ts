import assert from "node:assert/strict";
import { test } from "node:test";
import { clientIp, logSecurity } from "./security-log.ts";

function capture(fn: () => void): string[] {
  const lines: string[] = [];
  const real = console.warn;
  console.warn = (s: string) => lines.push(s);
  try {
    fn();
  } finally {
    console.warn = real;
  }
  return lines;
}

test("security lines never hold the raw IP or visitor id, and the same IP gives the same hash", () => {
  const [a, b] = capture(() => {
    logSecurity("rate_limited", { route: "chat", ip: "203.0.113.7", visitor: "abc-visitor" });
    logSecurity("rate_limited", { route: "chat", ip: "203.0.113.7" });
  });
  assert.ok(!a.includes("203.0.113.7") && !a.includes("abc-visitor"));
  assert.equal(JSON.parse(a).ip, JSON.parse(b).ip);
  assert.equal(JSON.parse(a).security, "rate_limited");
});

test("the IP is the last x-forwarded-for entry (the proxy's), so a caller can't fake it", () => {
  const req = (h: string) => new Request("http://x", { headers: { "x-forwarded-for": h } });
  assert.equal(clientIp(req("6.6.6.6, 203.0.113.7")), "203.0.113.7");
  assert.equal(clientIp(new Request("http://x")), "unknown");
});

test("x-porchlight-ip is trusted only with the shared secret", () => {
  const req = (h: Record<string, string>) => new Request("http://x", { headers: { "x-forwarded-for": "10.0.0.1", ...h } });
  const saved = process.env.EDGE_SECRET;
  try {
    process.env.EDGE_SECRET = "s3cret-value";
    assert.equal(clientIp(req({ "x-porchlight-edge": "s3cret-value", "x-porchlight-ip": "203.0.113.9" })), "203.0.113.9");
    assert.equal(clientIp(req({ "x-porchlight-edge": "wrong-secret!", "x-porchlight-ip": "203.0.113.9" })), "10.0.0.1", "wrong secret: header ignored");
    assert.equal(clientIp(req({ "x-porchlight-ip": "203.0.113.9" })), "10.0.0.1", "no secret: header ignored");
    delete process.env.EDGE_SECRET;
    assert.equal(clientIp(req({ "x-porchlight-edge": "x", "x-porchlight-ip": "203.0.113.9" })), "10.0.0.1", "no secret configured: never trusted");
  } finally {
    if (saved === undefined) delete process.env.EDGE_SECRET;
    else process.env.EDGE_SECRET = saved;
  }
});
