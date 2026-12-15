import assert from "node:assert/strict";
import { test } from "node:test";
import { isVisitorId } from "./visitor-id.ts";

test("keeps a real visitor id", () => {
  assert.equal(isVisitorId(crypto.randomUUID()), true);
});

test("replaces a missing, forged or padded cookie", () => {
  for (const id of [undefined, "", "admin", "../other-user", "00000000-0000-0000-0000-00000000000", `${crypto.randomUUID()}x`, ` ${crypto.randomUUID()}`]) {
    assert.equal(isVisitorId(id), false, String(id));
  }
});
