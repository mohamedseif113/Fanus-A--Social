export type IncomingWebhookEvent = {
  pageId: string;
  externalId: string;
  text: string;
  kind: "keyword_comment" | "keyword_dm";
  authorName?: string;
  commentId?: string;
  senderId?: string;
  createdAt?: string;
};

type MetaPayload = {
  object?: string;
  entry?: {
    id?: string;
    time?: number;
    changes?: {
      field?: string;
      value?: {
        item?: string;
        comment_id?: string;
        id?: string;
        message?: string;
        text?: string;
        from?: { id?: string; name?: string; username?: string };
      };
    }[];
    messaging?: {
      timestamp?: number;
      sender?: { id?: string };
      message?: { mid?: string; text?: string; is_echo?: boolean };
    }[];
  }[];
};

export function collectWebhookEvents(payload: unknown): IncomingWebhookEvent[] {
  const data = (payload ?? {}) as MetaPayload;
  const entries = data.entry ?? [];
  const events: IncomingWebhookEvent[] = [];

  for (const entry of entries) {
    if (!entry.id) continue;

    for (const change of entry.changes ?? []) {
      const value = change.value;
      if (!value) continue;

      // Facebook Page feed comment format
      if (value.item === "comment" && value.comment_id && value.message) {
        events.push({
          pageId: entry.id,
          externalId: value.comment_id,
          text: value.message,
          kind: "keyword_comment",
          authorName: value.from?.name ?? value.from?.username,
          commentId: value.comment_id,
          senderId: value.from?.id,
        });
        continue;
      }

      // Instagram comment webhook format (field === "comments")
      if (change.field === "comments" && value.id && value.text) {
        events.push({
          pageId: entry.id,
          externalId: value.id,
          text: value.text,
          kind: "keyword_comment",
          authorName: value.from?.username ?? value.from?.name,
          commentId: value.id,
          senderId: value.from?.id,
        });
      }
    }

    for (const messaging of entry.messaging ?? []) {
      if (messaging.message?.is_echo) continue;
      if (messaging.message?.mid && messaging.message.text && messaging.sender?.id && messaging.sender.id !== entry.id) {
        events.push({
          pageId: entry.id,
          externalId: messaging.message.mid,
          text: messaging.message.text,
          kind: "keyword_dm",
          authorName: messaging.sender.id,
          senderId: messaging.sender.id,
          createdAt: messaging.timestamp ? new Date(messaging.timestamp).toISOString() : undefined,
        });
      }
    }
  }

  return events;
}
