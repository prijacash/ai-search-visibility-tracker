import { EngineRequestError, postJson } from "../http";
import { extractStructuredAnswer, extractUrls, uniqueUrls } from "../parse-answer";
import { SYSTEM_PROMPT, userPrompt } from "../prompt";
import type { EngineAdapter, EngineAnswer } from "./types";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

interface GeminiCandidate {
  content?: { parts?: GeminiPart[] };
  groundingMetadata?: {
    groundingChunks?: Array<{ web?: { uri?: string } }>;
    webSearchQueries?: string[];
  };
  grounding_metadata?: {
    grounding_chunks?: Array<{ web?: { uri?: string } }>;
    web_search_queries?: string[];
  };
}

function supportsThinking(model: string): boolean {
  return /gemini-[3-9]/i.test(model);
}

function readGemini(payload: unknown): { text: string; urls: string[]; grounded: boolean } {
  const candidate = (payload as { candidates?: GeminiCandidate[] } | null)?.candidates?.[0];
  const parts = candidate?.content?.parts ?? [];
  const text = parts
    .filter((part) => part && !part.thought && typeof part.text === "string")
    .map((part) => part.text as string)
    .join("\n")
    .trim();
  const meta = candidate?.groundingMetadata;
  const legacy = candidate?.grounding_metadata;
  const chunks = meta?.groundingChunks ?? legacy?.grounding_chunks ?? [];
  const queries = meta?.webSearchQueries ?? legacy?.web_search_queries ?? [];
  const urls = chunks
    .map((chunk) => chunk.web?.uri)
    .filter((url): url is string => typeof url === "string" && url.length > 0);
  return { text, urls, grounded: urls.length > 0 || queries.length > 0 };
}

async function callGemini(
  model: string,
  apiKey: string,
  question: string,
  options: { grounding: boolean; thinking: boolean },
): Promise<EngineAnswer> {
  const generationConfig: Record<string, unknown> = {
    temperature: options.grounding ? 1 : 0.7,
    maxOutputTokens: 2048,
  };
  if (options.thinking) {
    generationConfig.thinkingConfig = { thinkingLevel: "MINIMAL" };
  }

  const payload = await postJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    { "x-goog-api-key": apiKey },
    {
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: userPrompt(question) }] }],
      generationConfig,
      ...(options.grounding ? { tools: [{ googleSearch: {} }] } : {}),
    },
  );

  const read = readGemini(payload);
  if (!read.text) {
    throw new EngineRequestError("Gemini returned an empty answer.", 400, false);
  }

  const structured = extractStructuredAnswer(read.text);
  const grounded = options.grounding && read.grounded;
  return {
    answer: structured.answer,
    businesses: structured.businesses,
    citedUrls: uniqueUrls([...read.urls, ...extractUrls(structured.answer)]),
    grounded,
    groundingNote:
      options.grounding && !read.grounded
        ? "Gemini did not use Google Search for this answer. It is not an AI-search baseline."
        : null,
  };
}

function ungroundedNote(reason: string): string {
  const detail = reason.replace(/\s+/g, " ").trim().slice(0, 180);
  return `Google Search grounding was unavailable (${detail}). This answer is ungrounded and is not an AI-search baseline.`;
}

/**
 * Free-tier Google Search grounding often returns 429 RESOURCE_EXHAUSTED.
 * That failure is specific to the grounded call: retry once without the search
 * tool and label the answer so it cannot be mistaken for a search baseline.
 * A 429 on the ungrounded retry is a real quota error and is not swallowed.
 */
export async function askGemini(question: string): Promise<EngineAnswer> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new EngineRequestError("GEMINI_API_KEY is not set.", 401, true);
  }
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const variants = [
    { grounding: true, thinking: supportsThinking(model) },
    { grounding: false, thinking: supportsThinking(model) },
    { grounding: false, thinking: false },
  ];

  let groundingFailure: string | null = null;
  let lastError: unknown;
  for (let index = 0; index < variants.length; index += 1) {
    const variant = variants[index];
    try {
      const answer = await callGemini(model, apiKey, question, variant);
      if (groundingFailure && !answer.grounded) {
        return { ...answer, grounded: false, groundingNote: ungroundedNote(groundingFailure) };
      }
      return answer;
    } catch (error) {
      lastError = error;
      const requestError = error instanceof EngineRequestError ? error : null;
      if (requestError?.status === 429) {
        if (variant.grounding && !requestError.fatal) {
          groundingFailure = requestError.message;
          continue;
        }
        throw error;
      }
      const retry =
        requestError !== null && !requestError.fatal && (requestError.status === 400 || requestError.status === 0);
      if (retry && variant.grounding) groundingFailure = requestError.message;
      if (!retry || index === variants.length - 1) throw error;
    }
  }
  throw lastError;
}

export const geminiAdapter: EngineAdapter = {
  id: "gemini",
  label: "Gemini",
  simulated: false,
  isConfigured() {
    return Boolean(process.env.GEMINI_API_KEY?.trim());
  },
  ask({ question }) {
    return askGemini(question);
  },
};
