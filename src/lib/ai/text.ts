import "server-only";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ReadySession } from "@/lib/auth/session";
import { openAiKey } from "./config";
import { generationPrompt, type GenerationRequest } from "./prompts";

const responseSchema = z.object({
  caption: z.string(),
  ideas: z.array(z.string()).default([]),
  hashtags: z.array(z.string()).default([]),
  alternative: z.string().default(""),
});

export type GeneratedCopy = z.infer<typeof responseSchema>;

export async function generateCopy(session: ReadySession, input: GenerationRequest) {
  const key = openAiKey();
  if (!key) {
    return { ok: false as const, error: "OPENAI_API_KEY is not configured." };
  }
  const supabase = await createClient();
  if (!supabase) {
    return { ok: false as const, error: "Supabase is not configured." };
  }
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await supabase
    .from("ai_generations")
    .select("id", { count: "exact", head: true })
    .eq("user_id", session.userId)
    .gte("created_at", since);
  if ((count ?? 0) >= 8) {
    return { ok: false as const, error: "Too many generation requests. Wait a minute and try again." };
  }

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Return only the requested JSON object." },
        { role: "user", content: generationPrompt(input) },
      ],
    }),
  });
  const payload = (await response.json().catch(() => null)) as {
    error?: { message?: string };
    usage?: { prompt_tokens?: number; completion_tokens?: number };
    choices?: { message?: { content?: string } }[];
  } | null;
  if (!response.ok || !payload?.choices?.[0]?.message?.content) {
    await supabase.from("ai_generations").insert({
      organization_id: session.organizationId,
      user_id: session.userId,
      kind: input.task,
      model: "gpt-4o-mini",
      status: "failed",
      error: payload?.error?.message ?? `OpenAI request failed (${response.status}).`,
    });
    return { ok: false as const, error: payload?.error?.message ?? "The AI provider rejected the request." };
  }

  let rawJson: unknown = null;
  try {
    rawJson = JSON.parse(payload.choices[0].message.content);
  } catch {
    await supabase.from("ai_generations").insert({
      organization_id: session.organizationId,
      user_id: session.userId,
      kind: input.task,
      model: "gpt-4o-mini",
      status: "failed",
      error: "Provider returned invalid JSON.",
    });
    return { ok: false as const, error: "The provider response was not valid JSON." };
  }

  const parsed = responseSchema.safeParse(rawJson);
  await supabase.from("ai_generations").insert({
    organization_id: session.organizationId,
    user_id: session.userId,
    kind: input.task,
    model: "gpt-4o-mini",
    status: parsed.success ? "succeeded" : "failed",
    error: parsed.success ? null : "The provider response was not valid content JSON.",
    input_tokens: payload.usage?.prompt_tokens ?? null,
    output_tokens: payload.usage?.completion_tokens ?? null,
  });
  if (!parsed.success) {
    return { ok: false as const, error: "The provider response was not valid content JSON." };
  }
  return { ok: true as const, content: parsed.data };
}
