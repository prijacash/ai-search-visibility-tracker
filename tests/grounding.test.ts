import { describe, expect, it } from "vitest";
import { normalizeRun, summarizeGrounding } from "../src/lib/grounding";
import type { QuestionResult, VisibilityRun } from "../src/lib/types";

function geminiResult(grounded: boolean): QuestionResult {
  return {
    questionId: "best-massage",
    question: "best massage near Westminster CA",
    engine: "gemini",
    answer: "An answer.",
    mentioned: false,
    position: null,
    citedUrls: [],
    businesses: [],
    match: null,
    grounded,
    groundingNote: grounded ? null : "ungrounded",
    error: null,
  };
}

describe("grounding summary", () => {
  it("treats a fully grounded live run as a baseline", () => {
    expect(
      summarizeGrounding({ mode: "live", engines: ["gemini"], results: [geminiResult(true)] }),
    ).toEqual({ searchBaseline: true, grounding: "grounded", groundingNote: null });
  });

  it("never treats an ungrounded or demo run as a baseline", () => {
    const ungrounded = summarizeGrounding({
      mode: "live",
      engines: ["gemini"],
      results: [geminiResult(false)],
    });
    const demo = summarizeGrounding({
      mode: "demo",
      engines: ["gemini"],
      results: [geminiResult(false)],
    });

    expect(ungrounded.searchBaseline).toBe(false);
    expect(ungrounded.grounding).toBe("ungrounded");
    expect(demo.searchBaseline).toBe(false);
    expect(demo.grounding).toBe("not-applicable");
  });

  it("fills the baseline fields when an older run file omits them", () => {
    const legacy = {
      version: 1,
      id: "old",
      ranAt: "2026-12-01T00:00:00.000Z",
      mode: "live",
      business: {
        name: "Cedar & Tide Massage",
        city: "Westminster",
        region: "CA",
        category: "massage studio",
        website: "https://cedarandtidemassage.example",
        aliases: [],
      },
      engines: ["gemini"],
      results: [geminiResult(false)],
    } as VisibilityRun;

    const normalized = normalizeRun(legacy);
    expect(normalized.searchBaseline).toBe(false);
    expect(normalized.grounding).toBe("ungrounded");
  });
});