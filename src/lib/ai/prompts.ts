export const generationLanguages = ["tr", "en", "ar"] as const;
export const generationTones = ["professional", "friendly", "bold", "informative"] as const;
export const generationPlatforms = ["facebook", "instagram", "generic"] as const;
export const generationLengths = ["short", "long"] as const;
export const generationTasks = ["caption", "ideas", "rewrite", "hashtags"] as const;

export type GenerationRequest = {
  task: (typeof generationTasks)[number];
  language: (typeof generationLanguages)[number];
  tone: (typeof generationTones)[number];
  platform: (typeof generationPlatforms)[number];
  length: (typeof generationLengths)[number];
  brief: string;
  sourceText?: string;
  brandContext?: string;
};

export function generationPrompt(input: GenerationRequest) {
  return [
    "You write social media content for a business workspace.",
    `Task: ${input.task}.`,
    `Language: ${input.language}. Write the caption, ideas, and hashtags in that language. When language is tr, write natural, professional Turkish.`,
    `Tone: ${input.tone}. Platform: ${input.platform}. Length: ${input.length}.`,
    "Return JSON with keys caption (string), ideas (string array), hashtags (string array without the hash mark), and alternative (string).",
    "Do not invent metrics or claim a post was published.",
    input.brandContext ? `Brand context: ${input.brandContext}` : "",
    `Brief: ${input.brief}`,
    input.sourceText ? `Existing text: ${input.sourceText}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
