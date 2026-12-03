import "server-only";
import { graphRequest } from "./graph";
import type { PublishAttempt } from "@/lib/publishing/decision";
import type { PostFormat } from "@/types/database";

async function waitForInstagramContainer(containerId: string, token: string): Promise<{ ready: boolean; transient: boolean; error?: string }> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const status = await graphRequest<{ status_code?: string }>(`/${containerId}?fields=status_code`, token);
    if (!status.ok) {
      return { ready: false, transient: status.transient, error: status.message };
    }
    const code = status.data.status_code;
    if (!code || code === "FINISHED" || code === "PUBLISHED") {
      return { ready: true, transient: false };
    }
    if (code === "ERROR" || code === "EXPIRED") {
      return { ready: false, transient: false, error: `Instagram media container status: ${code}` };
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  return { ready: false, transient: true, error: "Instagram media container is still processing." };
}

export async function publishToMeta(input: {
  provider: "facebook_page" | "instagram";
  externalId: string;
  token: string;
  body: string;
  imageUrl?: string | null;
  postFormat?: PostFormat;
}): Promise<PublishAttempt> {
  const format = input.postFormat ?? "feed";

  if (input.provider === "instagram") {
    if (!input.imageUrl) {
      return { ok: false, transient: false, error: "Instagram publishing requires an image URL Meta can fetch." };
    }
    const params =
      format === "story"
        ? new URLSearchParams({ media_type: "STORIES", image_url: input.imageUrl })
        : new URLSearchParams({ image_url: input.imageUrl, caption: input.body });

    const container = await graphRequest<{ id?: string }>(`/${input.externalId}/media`, input.token, {
      method: "POST",
      body: params,
    });
    if (!container.ok || !container.data.id) {
      return {
        ok: false,
        transient: container.ok ? false : container.transient,
        error: container.ok ? "Meta did not return a container id." : container.message,
      };
    }

    const ready = await waitForInstagramContainer(container.data.id, input.token);
    if (!ready.ready) {
      return { ok: false, transient: ready.transient, error: ready.error ?? "Instagram container is not ready." };
    }

    const published = await graphRequest<{ id?: string }>(`/${input.externalId}/media_publish`, input.token, {
      method: "POST",
      body: new URLSearchParams({ creation_id: container.data.id }),
    });
    if (!published.ok || !published.data.id) {
      return {
        ok: false,
        transient: published.ok ? false : published.transient,
        error: published.ok ? "Meta did not return an Instagram media id." : published.message,
      };
    }
    return { ok: true, externalId: published.data.id };
  }

  if (format === "story") {
    return {
      ok: false,
      transient: false,
      error: "Facebook Page Stories are not supported by this feed publisher. Use Instagram Story or Facebook Feed.",
    };
  }

  const path = input.imageUrl ? `/${input.externalId}/photos` : `/${input.externalId}/feed`;
  const body = new URLSearchParams(input.imageUrl ? { url: input.imageUrl, caption: input.body } : { message: input.body });
  const result = await graphRequest<{ id?: string; post_id?: string }>(path, input.token, { method: "POST", body });
  if (!result.ok) {
    return { ok: false, transient: result.transient, error: result.message };
  }
  const externalId = result.data.post_id || result.data.id;
  if (!externalId) {
    return { ok: false, transient: false, error: "Meta did not return a post id." };
  }
  return { ok: true, externalId };
}
