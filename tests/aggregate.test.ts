import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { aggregateRuns, prepareRuns } from "../src/lib/aggregate";
import { loadConfig } from "../src/lib/config";
import { buildSampleRuns } from "../src/lib/demo/history";
import { DEMO_WEEK_DATES } from "../src/lib/demo/weeks";
import { analyzeVisibility } from "../src/lib/mention";
import type { QuestionResult, VisibilityRun } from "../src/lib/types";

const config = loadConfig();
const samples = buildSampleRuns(config);

function result(partial: Partial<QuestionResult> & Pick<QuestionResult, "questionId" | "engine" | "mentioned">): QuestionResult {
  return {
    question: partial.questionId,
    answer: partial.answer ?? "",
    position: partial.position ?? null,
    citedUrls: partial.citedUrls ?? [],
    businesses: partial.businesses ?? [],
    match: partial.match ?? (partial.mentioned ? "name" : null),
    grounded: false,
    error: partial.error ?? null,
    ...partial,
  };
}

function run(id: string, ranAt: string, results: QuestionResult[]): VisibilityRun {
  return {
    version: 1,
    id,
    ranAt,
    mode: "live",
    business: config.business,
    engines: ["gemini"],
    results,
  };
}

describe("run aggregation", () => {
  it("computes mention rate, competitors, engines, and invisible questions", () => {
    const runs = [
      run("week-1", "2026-11-02T15:00:00.000Z", [
        result({
          questionId: "best-massage",
          engine: "gemini",
          mentioned: true,
          position: 2,
          businesses: [
            { name: "Oak & Ember Bodywork", position: 1, url: null },
            { name: "Cedar & Tide Massage", position: 2, url: null },
          ],
        }),
        result({
          questionId: "prenatal",
          engine: "gemini",
          mentioned: false,
          businesses: [{ name: "Solace Hour Massage", position: 1, url: null }],
        }),
        result({
          questionId: "thai",
          engine: "openai",
          mentioned: false,
          error: "timeout",
          businesses: [{ name: "Should Not Count", position: 1, url: null }],
        }),
      ]),
      run("week-2", "2026-11-09T15:00:00.000Z", [
        result({
          questionId: "best-massage",
          engine: "gemini",
          mentioned: true,
          position: 1,
          businesses: [
            { name: "Cedar & Tide Massage", position: 1, url: "https://cedarandtidemassage.example" },
            { name: "Oak & Ember Bodywork", position: 2, url: null },
          ],
        }),
        result({
          questionId: "prenatal",
          engine: "gemini",
          mentioned: false,
          answer: "Solace Hour Massage is the one that comes up.",
          businesses: [{ name: "Solace Hour Massage", position: 1, url: null }],
          citedUrls: ["https://solacehour.example/"],
        }),
      ]),
    ];

    const aggregates = aggregateRuns(runs, config.questions);

    expect(aggregates.series.map((point) => [point.date, point.mentionRate])).toEqual([
      ["2026-11-02", 0.5],
      ["2026-11-09", 0.5],
    ]);
    expect(aggregates.latestMentionRate).toBe(0.5);
    expect(aggregates.change).toBe(0);
    expect(aggregates.averagePosition).toBe(1);
    expect(aggregates.competitors.map((row) => row.name)).toEqual([
      "Oak & Ember Bodywork",
      "Solace Hour Massage",
    ]);
    expect(aggregates.competitors[0].appearances).toBe(2);
    expect(aggregates.engines.find((engine) => engine.engine === "gemini")?.mentionRate).toBe(0.5);
    expect(aggregates.invisible.map((item) => item.questionId)).toEqual(["prenatal"]);
    expect(aggregates.invisible[0].answers[0].citedUrls).toContain("https://solacehour.example/");
    expect(aggregates.invisible[0].answers[0].answer).toContain("Solace Hour Massage");
  });

  it("keeps the later result when two runs fall on the same day", () => {
    const early = run("morning", "2026-12-08T10:00:00.000Z", [
      result({ questionId: "best-massage", engine: "gemini", mentioned: false }),
    ]);
    const late = run("evening", "2026-12-08T18:00:00.000Z", [
      result({ questionId: "best-massage", engine: "gemini", mentioned: true, position: 1 }),
    ]);
    const [only] = prepareRuns([early, late]);
    expect(only.results).toHaveLength(1);
    expect(only.results[0].mentioned).toBe(true);
  });

  it("builds a rising fictional history with stable invisible questions", () => {
    for (const date of DEMO_WEEK_DATES) {
      expect(new Date(`${date}T15:00:00.000Z`).getUTCDay()).toBe(1);
    }

    const aggregates = aggregateRuns(samples, config.questions);
    const first = aggregates.series[0].mentionRate;
    const last = aggregates.series[aggregates.series.length - 1].mentionRate;

    expect(aggregates.series).toHaveLength(DEMO_WEEK_DATES.length);
    expect(first).toBeLessThan(0.4);
    expect(last).toBeGreaterThan(0.4);
    expect(last).toBeGreaterThan(first + 0.12);
    expect(aggregates.invisible.map((item) => item.questionId)).toEqual([
      "prenatal",
      "walk-in",
      "lymphatic",
      "sunday",
    ]);
    expect(aggregates.competitors[0].name).toBe("Oak & Ember Bodywork");
    expect(aggregates.competitors.some((row) => row.name === "Cedar & Tide Massage")).toBe(false);
    expect(aggregates.engines.map((engine) => engine.engine)).toEqual([
      "gemini",
      "perplexity",
      "openai",
      "anthropic",
    ]);

    for (const sample of samples) {
      expect(sample.mode).toBe("demo");
      expect(sample.business.website.endsWith(".example")).toBe(true);
      for (const item of sample.results) {
        const again = analyzeVisibility({
          answer: item.answer,
          citedUrls: item.citedUrls,
          businesses: item.businesses,
          profile: sample.business,
        });
        expect(again.mentioned).toBe(item.mentioned);
        if (["prenatal", "walk-in", "lymphatic", "sunday"].includes(item.questionId)) {
          expect(item.mentioned).toBe(false);
          expect(item.answer.toLowerCase()).not.toContain("cedar");
          expect(item.answer.toLowerCase()).not.toContain("cedarandtidemassage");
        }
      }
    }
  });

  it("matches the committed sample files", () => {
    const directory = path.join(process.cwd(), "data", "runs");
    const files = readdirSync(directory)
      .filter((file) => file.startsWith("sample-") && file.endsWith(".json"))
      .sort();
    const stored = files.map((file) => JSON.parse(readFileSync(path.join(directory, file), "utf8")));
    expect(stored).toEqual(samples);
  });
});
