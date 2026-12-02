import { z } from "zod";

const publicSchema = z.object({
  url: z.string().url(),
  anonKey: z.string().min(20),
});

export type PublicSupabaseConfig =
  | { status: "missing" }
  | { status: "invalid" }
  | { status: "ready"; url: string; anonKey: string };

export function getPublicSupabaseConfig(): PublicSupabaseConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

  if (!url && !anonKey) {
    return { status: "missing" };
  }

  const parsed = publicSchema.safeParse({ url, anonKey });
  if (!parsed.success) {
    return { status: "invalid" };
  }

  return { status: "ready", url: parsed.data.url, anonKey: parsed.data.anonKey };
}
