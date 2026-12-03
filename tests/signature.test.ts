import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { metaSignatureValid } from "../src/lib/meta/signature.ts";

test("webhook signature accepts the Meta HMAC and rejects a mismatch", () => {
  const body = "{\"ok\":true}";
  const secret = "app-secret";
  const signature = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
  assert.equal(metaSignatureValid(secret, body, signature), true);
  assert.equal(metaSignatureValid(secret, body, "sha256=deadbeef"), false);
  assert.equal(metaSignatureValid("", body, signature), false);
});
