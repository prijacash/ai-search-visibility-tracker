export const ENGINE_ORDER = ["gemini", "perplexity", "openai", "anthropic"] as const;

export type EngineId = (typeof ENGINE_ORDER)[number];

export const ENGINE_LABELS: Record<EngineId, string> = {
  gemini: "Gemini",
  perplexity: "Perplexity",
  openai: "OpenAI",
  anthropic: "Anthropic",
};

export type MatchKind = "name" | "alias" | "domain" | "fuzzy";

export type RunMode = "demo" | "live";

/** Whether Gemini answers in a run used Google Search grounding. */
export type GroundingKind = "grounded" | "ungrounded" | "mixed" | "not-applicable";

export interface BusinessProfile {
  name: string;
  city: string;
  region: string;
  category: string;
  website: string;
  aliases: string[];
}

export interface Question {
  id: string;
  text: string;
}

export interface TrackerConfig {
  business: BusinessProfile;
  questions: Question[];
}

export interface ExtractedBusiness {
  name: string;
  position: number;
  url: string | null;
}

export interface QuestionResult {
  questionId: string;
  question: string;
  engine: EngineId;
  answer: string;
  mentioned: boolean;
  position: number | null;
  citedUrls: string[];
  businesses: ExtractedBusiness[];
  match: MatchKind | null;
  grounded: boolean;
  /** Why this answer is not a grounded AI-search measurement, when that is the case. */
  groundingNote: string | null;
  error: string | null;
}

export interface VisibilityRun {
  version: 1;
  id: string;
  ranAt: string;
  mode: RunMode;
  business: BusinessProfile;
  engines: EngineId[];
  results: QuestionResult[];
  /**
   * True only for a live run whose successful Gemini answers all used Google Search.
   * Demo runs and ungrounded fallbacks are never a baseline.
   */
  searchBaseline: boolean;
  grounding: GroundingKind;
  groundingNote: string | null;
}

export interface EngineDayStat {
  mentioned: number;
  total: number;
}

export interface DatePoint {
  date: string;
  mentionRate: number;
  mentioned: number;
  total: number;
  byEngine: Partial<Record<EngineId, EngineDayStat>>;
}

export interface CompetitorRow {
  name: string;
  appearances: number;
  share: number;
}

export interface EngineStat {
  engine: EngineId;
  label: string;
  mentioned: number;
  total: number;
  mentionRate: number;
  averagePosition: number | null;
}

export interface InvisibleAnswer {
  engine: EngineId;
  ranAt: string;
  answer: string;
  citedUrls: string[];
  businesses: ExtractedBusiness[];
  error: string | null;
}

export interface InvisibleQuestion {
  questionId: string;
  question: string;
  answers: InvisibleAnswer[];
}

export interface Aggregates {
  latestMentionRate: number;
  change: number;
  averagePosition: number | null;
  questionCount: number;
  series: DatePoint[];
  competitors: CompetitorRow[];
  engines: EngineStat[];
  invisible: InvisibleQuestion[];
}

export interface Banner {
  tone: "demo" | "waiting" | "live";
  title: string;
  body: string;
}
