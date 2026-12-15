import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { register } from "./instrumentation.ts";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

test("startup refuses when THESYS_API_KEY or APP_ID is missing", () => {
  process.env.NEXT_RUNTIME = "nodejs";
  process.env.THESYS_API_KEY = "x";
  process.env.APP_ID = "x";
  assert.doesNotThrow(() => register());
  delete process.env.APP_ID;
  assert.throws(() => register(), /APP_ID/);
  process.env.APP_ID = "x";
  delete process.env.THESYS_API_KEY;
  assert.throws(() => register(), /THESYS_API_KEY/);
});
