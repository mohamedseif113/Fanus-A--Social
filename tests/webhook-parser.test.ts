import assert from "node:assert/strict";
import test from "node:test";
import { collectWebhookEvents } from "../src/lib/inbox/webhook-parser.ts";

test("parses Facebook Page comments, Instagram comments, and DMs while ignoring echoes", () => {
  const events = collectWebhookEvents({
    entry: [
      {
        id: "page-1",
        changes: [
          {
            field: "feed",
            value: { item: "comment", comment_id: "fb-c1", message: "Fiyat nedir?", from: { id: "u1", name: "Ali" } },
          },
        ],
        messaging: [
          { sender: { id: "u2" }, message: { mid: "m1", text: "Bilgi alabilir miyim?" } },
          { sender: { id: "page-1" }, message: { mid: "m-echo", text: "Yanıt", is_echo: true } },
        ],
      },
      {
        id: "ig-1",
        changes: [
          {
            field: "comments",
            value: { id: "ig-c1", text: "Demo talep ediyorum", from: { id: "u3", username: "ayse" } },
          },
        ],
      },
    ],
  });

  assert.equal(events.length, 3);
  assert.deepEqual(
    events.map((e) => ({ kind: e.kind, externalId: e.externalId, authorName: e.authorName })),
    [
      { kind: "keyword_comment", externalId: "fb-c1", authorName: "Ali" },
      { kind: "keyword_dm", externalId: "m1", authorName: "u2" },
      { kind: "keyword_comment", externalId: "ig-c1", authorName: "ayse" },
    ],
  );
});
