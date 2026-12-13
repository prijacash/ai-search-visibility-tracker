import { summarizeGrounding } from "../grounding";
import { analyzeVisibility } from "../mention";
import { loadConfig } from "../config";
import type { EngineId, Question, QuestionResult, TrackerConfig, VisibilityRun } from "../types";
import { ENGINE_ORDER } from "../types";
import { synthesizeDemoAnswer } from "./synthesize";
import { DEMO_WEEK_DATES } from "./weeks";

export function buildDemoResult(
  config: TrackerConfig,
  question: Question,
  engine: EngineId,
  ranAt: string,
): QuestionResult {
  const synthesized = synthesizeDemoAnswer({ config, question, engine, ranAt });
  const analysis = analyzeVisibility({
    answer: synthesized.answer,
    citedUrls: synthesized.citedUrls,
    businesses: synthesized.businesses,
    profile: config.business,
  });

  return {
    questionId: question.id,
    question: question.text,
    engine,
    answer: analysis.answer,
    mentioned: analysis.mentioned,
    position: analysis.position,
    citedUrls: analysis.citedUrls,
    businesses: analysis.businesses,
    match: analysis.match,
    grounded: false,
    groundingNote: null,
    error: null,
  };
}

export function buildSampleRun(config: TrackerConfig, ranAt: string): VisibilityRun {
  const results = ENGINE_ORDER.flatMap((engine) =>
    config.questions.map((question) => buildDemoResult(config, question, engine, ranAt)),
  );
  const day = ranAt.slice(0, 10);
  const draft = {
    version: 1 as const,
    id: `sample-${day}`,
    ranAt,
    mode: "demo" as const,
    business: config.business,
    engines: [...ENGINE_ORDER],
    results,
  };
  return { ...draft, ...summarizeGrounding(draft) };
}

export function buildSampleRuns(config: TrackerConfig = loadConfig()): VisibilityRun[] {
  return DEMO_WEEK_DATES.map((date) => buildSampleRun(config, `${date}T15:00:00.000Z`));
}
