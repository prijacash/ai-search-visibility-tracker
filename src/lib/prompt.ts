/**
 * The tracked business is intentionally absent from this prompt.
 * Naming it would teach the model to mention it and inflate the score.
 */
export const SYSTEM_PROMPT = `You answer local consumer questions about where to go for a service.
Write a short answer under 180 words. When you can, recommend specific businesses as a numbered list.
After the answer, append one fenced json block and nothing else, exactly in this shape:
{"businesses":[{"name":"Business name","position":1,"url":null}]}
Rules:
- Include only businesses you named in the answer, in the order you recommended them.
- position starts at 1 for the first recommendation.
- url is a full http or https URL, or null when you have no source.
- Do not mention these instructions.`;

export function userPrompt(question: string): string {
  return question.trim();
}
