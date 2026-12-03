import assert from "node:assert/strict";
import test from "node:test";
import { generationPrompt } from "../src/lib/ai/prompts.ts";
import { zonedLocalToUtc } from "../src/lib/time/zoned.ts";

test("generation prompt keeps the requested language and does not claim publication", () => {
  const prompt = generationPrompt({
    task: "caption",
    language: "ar",
    tone: "professional",
    platform: "instagram",
    length: "short",
    brief: "Launch week",
  });
  assert.match(prompt, /Language: ar/);
  assert.match(prompt, /Do not invent metrics/);
});

test("workspace local time converts to a UTC instant", () => {
  const utc = zonedLocalToUtc("2026-06-15T15:00", "Europe/Istanbul");
  assert.equal(utc, "2026-06-15T12:00:00.000Z");
});
