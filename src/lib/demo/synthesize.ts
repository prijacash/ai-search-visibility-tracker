import {
  DEMO_COMPETITORS,
  DIFFICULTY_CURVE,
  ENGINE_BIAS,
  QUESTION_DIFFICULTY,
  TARGET_BLURBS,
  type DemoCompetitor,
} from "./catalog";
import { DEMO_WEEK_DATES } from "./weeks";
import type { EngineId, ExtractedBusiness, Question, TrackerConfig } from "../types";

const INTROS = [
  "For this search, these Westminster studios come up most often:",
  "These are the Westminster, CA rooms that surface for this question:",
  "If you are looking in Westminster, start with this short list:",
];

const ROUNDUP_URL = "https://oclocalnotes.example/westminster-massage";

export function unitInterval(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

export function weekIndexFor(ranAt: string): number {
  const date = ranAt.slice(0, 10);
  const exact = DEMO_WEEK_DATES.indexOf(date);
  if (exact >= 0) return exact;
  const first = Date.parse(`${DEMO_WEEK_DATES[0]}T00:00:00.000Z`);
  const current = Date.parse(`${date}T00:00:00.000Z`);
  const weeks = Math.round((current - first) / (7 * 24 * 60 * 60 * 1000));
  return Math.max(0, Math.min(DEMO_WEEK_DATES.length - 1, weeks));
}

function pickCompetitors(seed: string): DemoCompetitor[] {
  const ranked = [...DEMO_COMPETITORS].sort((a, b) => {
    const aScore = unitInterval(`${seed}:${a.name}`) / a.weight;
    const bScore = unitInterval(`${seed}:${b.name}`) / b.weight;
    return aScore - bScore;
  });
  const selected: DemoCompetitor[] = [];
  for (const competitor of ranked) {
    if (unitInterval(`${seed}:include:${competitor.name}`) < competitor.weight) {
      selected.push(competitor);
    }
    if (selected.length === 4) break;
  }
  if (selected.length < 3) {
    for (const competitor of ranked) {
      if (!selected.includes(competitor)) selected.push(competitor);
      if (selected.length === 3) break;
    }
  }
  return selected;
}

function mentionProbability(questionId: string, engine: EngineId, ranAt: string, seed: string): number {
  const difficulty = QUESTION_DIFFICULTY[questionId] ?? "medium";
  if (difficulty === "invisible") return 0;
  const [start, end] = DIFFICULTY_CURVE[difficulty];
  const t = weekIndexFor(ranAt) / (DEMO_WEEK_DATES.length - 1);
  const jitter = (unitInterval(`${seed}:jitter`) - 0.5) * 0.1;
  return Math.min(0.94, Math.max(0, start + (end - start) * t + ENGINE_BIAS[engine] + jitter));
}

function desiredPosition(seed: string, ranAt: string): number {
  const roll = unitInterval(`${seed}:rank`);
  const week = weekIndexFor(ranAt);
  if (week >= 5) return roll < 0.55 ? 1 : 2;
  if (week >= 2) return roll < 0.25 ? 1 : roll < 0.7 ? 2 : 3;
  return roll < 0.15 ? 1 : roll < 0.55 ? 2 : 3;
}

export interface DemoAnswer {
  answer: string;
  citedUrls: string[];
  businesses: ExtractedBusiness[];
  grounded: boolean;
  groundingNote: string | null;
}

export function synthesizeDemoAnswer(input: {
  config: TrackerConfig;
  question: Question;
  engine: EngineId;
  ranAt: string;
}): DemoAnswer {
  const seed = `${input.ranAt.slice(0, 10)}:${input.question.id}:${input.engine}`;
  const include = unitInterval(`${seed}:mention`) < mentionProbability(input.question.id, input.engine, input.ranAt, seed);
  const competitors = pickCompetitors(seed);
  const entries: Array<{ name: string; url: string; blurb: string }> = competitors.map((competitor) => ({
    name: competitor.name,
    url: `https://${competitor.domain}/`,
    blurb: competitor.blurbs[unitInterval(`${seed}:blurb:${competitor.name}`) < 0.5 ? 0 : 1],
  }));

  if (include) {
    const blurb = TARGET_BLURBS[Math.floor(unitInterval(`${seed}:target-blurb`) * TARGET_BLURBS.length)];
    const index = Math.min(entries.length, desiredPosition(seed, input.ranAt) - 1);
    entries.splice(index, 0, {
      name: input.config.business.name,
      url: input.config.business.website,
      blurb,
    });
  }

  const intro = INTROS[Math.floor(unitInterval(`${seed}:intro`) * INTROS.length)];
  const lines = entries.map(
    (entry, index) => `${index + 1}. ${entry.name} — ${entry.blurb}. ${entry.url}`,
  );
  let answer = `${intro}\n\n${lines.join("\n")}`;
  const citedUrls = entries.map((entry) => entry.url);
  if (unitInterval(`${seed}:roundup`) < 0.35) {
    answer += `\n\nA neighborhood roundup links the same rooms: ${ROUNDUP_URL}`;
    citedUrls.push(ROUNDUP_URL);
  }

  return {
    answer,
    citedUrls,
    businesses: entries.map((entry, index) => ({
      name: entry.name,
      position: index + 1,
      url: entry.url,
    })),
    grounded: false,
    groundingNote: null,
  };
}
