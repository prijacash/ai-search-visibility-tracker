import { EngineRequestError, postJson } from "../http";
import { extractStructuredAnswer, extractUrls, uniqueUrls } from "../parse-answer";
import { SYSTEM_PROMPT, userPrompt } from "../prompt";
import type { EngineId } from "../types";
import type { EngineAdapter, EngineAnswer } from "./types";

function textFromContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part && typeof part.text === "string") {
        return part.text;
      }
      return "";
    })
    .join("\n")
    .trim();
}

function toAnswer(raw: string, extraUrls: string[] = []): EngineAnswer {
  const structured = extractStructuredAnswer(raw);
  return {
    answer: structured.answer,
    businesses: structured.businesses,
    citedUrls: uniqueUrls([...extraUrls, ...extractUrls(structured.answer)]),
    grounded: false,
    groundingNote: null,
  };
}

function createStub(options: {
  id: EngineId;
  label: string;
  envKey: string;
  modelEnv: string;
  defaultModel: string;
  endpoint: string;
  headers: (apiKey: string) => Record<string, string>;
  body: (model: string, question: string) => unknown;
  read: (payload: unknown) => { text: string; urls: string[] };
}): EngineAdapter {
  return {
    id: options.id,
    label: options.label,
    simulated: false,
    isConfigured() {
      return Boolean(process.env[options.envKey]?.trim());
    },
    async ask({ question }) {
      const apiKey = process.env[options.envKey]?.trim();
      if (!apiKey) {
        throw new EngineRequestError(`${options.envKey} is not set.`, 401, true);
      }
      const model = process.env[options.modelEnv]?.trim() || options.defaultModel;
      const payload = await postJson(options.endpoint, options.headers(apiKey), options.body(model, question));
      const read = options.read(payload);
      if (!read.text) {
        throw new EngineRequestError(`${options.label} returned an empty answer.`, 502, false);
      }
      return toAnswer(read.text, read.urls);
    },
  };
}

export const openaiAdapter = createStub({
  id: "openai",
  label: "OpenAI",
  envKey: "OPENAI_API_KEY",
  modelEnv: "OPENAI_MODEL",
  defaultModel: "gpt-5.4-mini",
  endpoint: "https://api.openai.com/v1/chat/completions",
  headers: (apiKey) => ({ authorization: `Bearer ${apiKey}` }),
  body: (model, question) => ({
    model,
    temperature: 0.7,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt(question) },
    ],
  }),
  read: (payload) => {
    const content = (payload as { choices?: Array<{ message?: { content?: unknown } }> })?.choices?.[0]?.message
      ?.content;
    return { text: textFromContent(content), urls: [] };
  },
});

export const perplexityAdapter = createStub({
  id: "perplexity",
  label: "Perplexity",
  envKey: "PERPLEXITY_API_KEY",
  modelEnv: "PERPLEXITY_MODEL",
  defaultModel: "sonar",
  endpoint: "https://api.perplexity.ai/chat/completions",
  headers: (apiKey) => ({ authorization: `Bearer ${apiKey}` }),
  body: (model, question) => ({
    model,
    temperature: 0.7,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt(question) },
    ],
  }),
  read: (payload) => {
    const record = payload as {
      citations?: unknown;
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const urls = Array.isArray(record.citations)
      ? record.citations.filter((url): url is string => typeof url === "string")
      : [];
    return { text: textFromContent(record.choices?.[0]?.message?.content), urls };
  },
});

export const anthropicAdapter = createStub({
  id: "anthropic",
  label: "Anthropic",
  envKey: "ANTHROPIC_API_KEY",
  modelEnv: "ANTHROPIC_MODEL",
  defaultModel: "claude-haiku-4-5",
  endpoint: "https://api.anthropic.com/v1/messages",
  headers: (apiKey) => ({
    "x-api-key": apiKey,
    "anthropic-version": "2023-06-01",
  }),
  body: (model, question) => ({
    model,
    max_tokens: 1200,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: userPrompt(question) }],
  }),
  read: (payload) => {
    const content = (payload as { content?: unknown })?.content;
    return { text: textFromContent(content), urls: [] };
  },
});
