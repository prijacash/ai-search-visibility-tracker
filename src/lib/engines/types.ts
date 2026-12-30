import type { EngineId, ExtractedBusiness } from "../types";

export interface EngineAnswer {
  answer: string;
  citedUrls: string[];
  businesses: ExtractedBusiness[];
  grounded: boolean;
  groundingNote: string | null;
}

export interface EngineAdapter {
  id: EngineId;
  label: string;
  /** True when answers are fabricated sample data and no network call is made. */
  simulated: boolean;
  isConfigured(): boolean;
  ask(input: { question: string }): Promise<EngineAnswer>;
}
