import assert from "node:assert/strict";
import test from "node:test";
import { classifyPagesResult, sanitizeProviderMessage } from "../src/lib/meta/oauth-diagnostics.ts";

test("sanitizeProviderMessage redacts sensitive OAuth parameters", () => {
  const sanitized = sanitizeProviderMessage(
    "Invalid request access_token=EAA12345&client_secret=sec123&code=abc999",
  );
  assert.equal(sanitized?.includes("EAA12345"), false);
  assert.equal(sanitized?.includes("sec123"), false);
  assert.equal(sanitized?.includes("abc999"), false);
  assert.match(sanitized ?? "", /access_token=\[redacted\]/);
});

test("classifyPagesResult distinguishes API failures from empty pages array", () => {
  assert.deepEqual(
    classifyPagesResult({ ok: true, status: 200, data: [] }),
    { kind: "empty" },
  );
  assert.deepEqual(
    classifyPagesResult({ ok: true, status: 200, data: [{ id: "1", name: "Fanus" }] }),
    { kind: "ok", count: 1 },
  );
  assert.deepEqual(
    classifyPagesResult({
      ok: false,
      status: 400,
      data: null,
      error: { message: "Missing pages_show_list", code: 200 },
    }),
    { kind: "api_error", status: 400, error: { message: "Missing pages_show_list", code: 200 } },
  );
});
