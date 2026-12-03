import "server-only";

export function aiPublicStatus() {
  const missing = process.env.OPENAI_API_KEY?.trim() ? [] : ["OPENAI_API_KEY"];
  return { configured: missing.length === 0, missing };
}

export function openAiKey() {
  return process.env.OPENAI_API_KEY?.trim() || null;
}
