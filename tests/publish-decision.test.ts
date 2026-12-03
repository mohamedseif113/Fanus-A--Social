import assert from "node:assert/strict";
import test from "node:test";
import { acceptedPublication, shouldRetry } from "../src/lib/publishing/decision.ts";

test("a post is not accepted without an external id", () => {
  assert.equal(acceptedPublication({ ok: true }), false);
  assert.equal(acceptedPublication({ ok: true, externalId: "  " }), false);
  assert.equal(acceptedPublication({ ok: false, externalId: "123" }), false);
  assert.equal(acceptedPublication({ ok: true, externalId: "1789" }), true);
});

test("only transient failures are retried before the attempt limit", () => {
  assert.equal(shouldRetry({ ok: false, transient: true }, 1, 3), true);
  assert.equal(shouldRetry({ ok: false, transient: false }, 1, 3), false);
  assert.equal(shouldRetry({ ok: false, transient: true }, 3, 3), false);
  assert.equal(shouldRetry({ ok: true, externalId: "1", transient: true }, 1, 3), false);
});
