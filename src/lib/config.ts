import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import bundled from "../../config/business.json";
import type { BusinessProfile, Question, TrackerConfig } from "./types";

interface RawConfig {
  business?: Partial<BusinessProfile>;
  questions?: Array<Partial<Question>>;
}

export function parseConfig(raw: unknown): TrackerConfig {
  if (!raw || typeof raw !== "object") {
    throw new Error("Tracker config must be a JSON object.");
  }

  const value = raw as RawConfig;
  const business = value.business;
  if (
    !business?.name?.trim() ||
    !business.city?.trim() ||
    !business.region?.trim() ||
    !business.category?.trim() ||
    !business.website?.trim()
  ) {
    throw new Error(
      "config/business.json needs business name, city, region, category, and website.",
    );
  }

  if (!Array.isArray(value.questions) || value.questions.length === 0) {
    throw new Error("config/business.json needs at least one question.");
  }

  const questions = value.questions.map((question, index) => {
    if (!question?.id?.trim() || !question.text?.trim()) {
      throw new Error(`Question ${index + 1} needs an id and text.`);
    }
    return { id: question.id.trim(), text: question.text.trim() };
  });

  const ids = new Set<string>();
  const texts = new Set<string>();
  for (const question of questions) {
    if (ids.has(question.id)) {
      throw new Error(`Duplicate question id "${question.id}".`);
    }
    if (texts.has(question.text)) {
      throw new Error(`Duplicate question text "${question.text}".`);
    }
    ids.add(question.id);
    texts.add(question.text);
  }

  return {
    business: {
      name: business.name.trim(),
      city: business.city.trim(),
      region: business.region.trim(),
      category: business.category.trim(),
      website: business.website.trim(),
      aliases: (business.aliases ?? []).map((alias) => alias.trim()).filter(Boolean),
    },
    questions,
  };
}

export function loadConfig(): TrackerConfig {
  const file = path.join(process.cwd(), "config", "business.json");
  if (existsSync(file)) {
    return parseConfig(JSON.parse(readFileSync(file, "utf8")));
  }
  return parseConfig(bundled);
}

export function hasAnyEngineKey(): boolean {
  return Boolean(
    process.env.GEMINI_API_KEY?.trim() ||
      process.env.OPENAI_API_KEY?.trim() ||
      process.env.PERPLEXITY_API_KEY?.trim() ||
      process.env.ANTHROPIC_API_KEY?.trim(),
  );
}
