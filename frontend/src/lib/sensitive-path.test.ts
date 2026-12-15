import assert from "node:assert/strict";
import { test } from "node:test";
import { isSensitivePath } from "./sensitive-path.ts";

test("hidden pages and files are blocked", () => {
  for (const p of ["/admin", "/Admin/users", "/wp-admin", "/dashboard", "/.env", "/.git/config", "/api/admin", "/backup.sql", "/server.key", "/app.js.map", "/spike/extract.mjs", "/docs/SRD.md", "/config"]) {
    assert.ok(isSensitivePath(p), p);
  }
});

test("the app's own pages and routes are not", () => {
  for (const p of ["/", "/api/chat", "/api/health", "/api/frontend-token", "/api/discharge/extract", "/porchlight/logo.svg"]) {
    assert.ok(!isSensitivePath(p), p);
  }
});
