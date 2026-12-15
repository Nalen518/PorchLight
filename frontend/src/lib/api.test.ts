import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { ApiError, ContractError, postJson } from "./api.ts";
import { EXTRACT_SCENARIOS } from "./care/fixtures.ts";
import { ApiErrorBody, ExtractResponse } from "./care/types.ts";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});
const respond = (status: number, body: unknown) => {
  globalThis.fetch = async () => new Response(JSON.stringify(body), { status });
};

test("every mock scenario parses with the contract schemas", () => {
  for (const [name, { status, body }] of Object.entries(EXTRACT_SCENARIOS)) {
    const schema = status === 200 ? ExtractResponse : ApiErrorBody;
    assert.ok(schema.safeParse(body).success, name);
  }
});

test("client returns parsed data on 200", async () => {
  respond(200, EXTRACT_SCENARIOS.ok.body);
  const res = await postJson("/api/discharge/extract", {}, ExtractResponse);
  assert.equal(res.takeMeds.length, 5);
});

test("client throws ApiError with the server's message and type", async () => {
  respond(429, EXTRACT_SCENARIOS.dailyLimit.body);
  await assert.rejects(postJson("/x", {}, ExtractResponse), (e) => {
    assert.ok(e instanceof ApiError);
    assert.equal(e.status, 429);
    assert.equal(e.type, "demo_limit");
    assert.equal(e.message, "Daily demo limit reached. Try tomorrow.");
    return true;
  });
});

test("client throws ContractError on a wrong 200 shape, never adapts", async () => {
  respond(200, { takeMeds: [{ name: "X" }] });
  await assert.rejects(postJson("/x", {}, ExtractResponse), ContractError);
});

test("client throws ContractError on an error body that isn't {error:{message}}", async () => {
  respond(500, { oops: true });
  await assert.rejects(postJson("/x", {}, ExtractResponse), ContractError);
});
