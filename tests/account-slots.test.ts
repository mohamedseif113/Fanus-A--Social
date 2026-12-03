import assert from "node:assert/strict";
import test from "node:test";
import { remainingAccountCapacity } from "../src/lib/accounts/slots.ts";

test("enforces 3-account default limit for new connections and allows reconnecting existing accounts", () => {
  const blocked = remainingAccountCapacity({
    maxAccounts: 3,
    existingConnectedKeys: ["instagram:1", "facebook_page:2"],
    selectedKeys: ["instagram:3", "facebook_page:4"],
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.totalAfter, 4);

  const reconnectAllowed = remainingAccountCapacity({
    maxAccounts: 3,
    existingConnectedKeys: ["instagram:1", "facebook_page:2", "instagram:3"],
    selectedKeys: ["instagram:1", "instagram:3"],
  });
  assert.equal(reconnectAllowed.allowed, true);
  assert.equal(reconnectAllowed.netNew, 0);
  assert.equal(reconnectAllowed.totalAfter, 3);
});

test("supports configurable slot limits", () => {
  const expanded = remainingAccountCapacity({
    maxAccounts: 5,
    existingConnectedKeys: ["instagram:1", "facebook_page:2", "instagram:3"],
    selectedKeys: ["facebook_page:4"],
  });
  assert.equal(expanded.allowed, true);
  assert.equal(expanded.totalAfter, 4);
});
