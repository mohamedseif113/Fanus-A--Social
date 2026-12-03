import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

function flattenKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...flattenKeys(v as Record<string, unknown>, next));
    } else {
      keys.push(next);
    }
  }
  return keys.sort();
}

test("English and Turkish locale files contain identical translation keys", () => {
  const en = JSON.parse(fs.readFileSync(new URL("../messages/en.json", import.meta.url), "utf8")) as Record<string, unknown>;
  const tr = JSON.parse(fs.readFileSync(new URL("../messages/tr.json", import.meta.url), "utf8")) as Record<string, unknown>;
  assert.deepEqual(flattenKeys(en), flattenKeys(tr));
});
