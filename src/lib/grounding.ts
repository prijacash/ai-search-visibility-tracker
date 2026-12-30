import type { GroundingKind, QuestionResult, RunMode, VisibilityRun } from "./types";

const DEMO_NOTE = "Demo answers are simulated. They are not an AI-search baseline.";
const UNGROUNDED_NOTE =
  "Gemini answered without Google Search grounding. This run is not an AI-search baseline.";
const MIXED_NOTE =
  "Only some Gemini answers used Google Search grounding. Ungrounded answers are not an AI-search baseline.";

export function summarizeGrounding(run: {
  mode: RunMode;
  engines: VisibilityRun["engines"];
  results: QuestionResult[];
}): { searchBaseline: boolean; grounding: GroundingKind; groundingNote: string | null } {
  if (run.mode === "demo") {
    return { searchBaseline: false, grounding: "not-applicable", groundingNote: DEMO_NOTE };
  }

  const gemini = run.results.filter((result) => result.engine === "gemini" && result.error === null);
  if (gemini.length === 0) {
    return {
      searchBaseline: false,
      grounding: "not-applicable",
      groundingNote: run.engines.includes("gemini")
        ? "Gemini did not return a successful answer, so this run is not an AI-search baseline."
        : "This run did not call Gemini, so it is not a Google Search grounding baseline.",
    };
  }

  const grounded = gemini.filter((result) => result.grounded).length;
  if (grounded === gemini.length) {
    return { searchBaseline: true, grounding: "grounded", groundingNote: null };
  }
  if (grounded === 0) {
    return { searchBaseline: false, grounding: "ungrounded", groundingNote: UNGROUNDED_NOTE };
  }
  return { searchBaseline: false, grounding: "mixed", groundingNote: MIXED_NOTE };
}

/** Fill grounding fields on runs saved before those fields existed. */
export function normalizeRun(run: VisibilityRun): VisibilityRun {
  const results = run.results.map((result) => ({
    ...result,
    grounded: Boolean(result.grounded),
    groundingNote: result.groundingNote ?? null,
  }));
  return { ...run, results, ...summarizeGrounding({ ...run, results }) };
}
