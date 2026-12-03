import assert from "node:assert/strict";
import test from "node:test";
import { encryptSecret, decryptSecret } from "../src/lib/crypto/tokens.ts";

test("token encryption round-trips and does not store the raw token", () => {
  process.env.TOKEN_ENCRYPTION_KEY = "test-key-that-is-at-least-32-characters";
  const token = "page-access-token-value";
  const stored = encryptSecret(token);
  assert.equal(stored.startsWith("v1."), true);
  assert.equal(stored.includes(token), false);
  assert.equal(decryptSecret(stored), token);
});
