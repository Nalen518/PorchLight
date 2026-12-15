import assert from "node:assert/strict";
import { test } from "node:test";
import { readCapped } from "./read-capped.ts";

// A streamed body has no content-length: the case a plain req.text() would read to the end.
const streamed = (chunks: string[]) =>
  new Request("http://x", {
    method: "POST",
    duplex: "half",
    body: new ReadableStream({
      start(c) {
        for (const s of chunks) c.enqueue(new TextEncoder().encode(s));
        c.close();
      },
    }),
  } as RequestInit);

test("a body under the limit is read whole, multi-byte text included", async () => {
  assert.equal(await readCapped(streamed(["héllo ", "wörld"]), 100), "héllo wörld");
});

test("a streamed body over the limit is cut off, with no content-length to warn us", async () => {
  const req = streamed(["x".repeat(60), "x".repeat(60)]);
  assert.equal(req.headers.get("content-length"), null);
  assert.equal(await readCapped(req, 100), null);
});

test("a declared length over the limit is refused before reading", async () => {
  const req = new Request("http://x", { method: "POST", headers: { "content-length": "999" }, body: "hi" });
  assert.equal(await readCapped(req, 100), null);
});
