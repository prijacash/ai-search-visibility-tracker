import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/lib/config";
import { createDemoAdapters } from "../src/lib/demo/adapters";
import { runVisibilityCheck } from "../src/lib/runner";
import { MemoryRunStore } from "../src/lib/storage/memory";

describe("visibility runner", () => {
  it("records a demo run without calling a network", async () => {
    const config = {
      ...loadConfig(),
      questions: loadConfig().questions.slice(0, 2),
    };
    const ranAt = "2026-12-08T15:00:00.000Z";
    const store = new MemoryRunStore();
    const report = await runVisibilityCheck({
      now: new Date(ranAt),
      store,
      config,
      engines: createDemoAdapters(config, ranAt),
      mode: "demo",
    });

    expect(report.persisted).toBe(true);
    expect(report.filePath).toBe(`memory://${report.run.id}`);
    expect(report.run.mode).toBe("demo");
    expect(report.run.results).toHaveLength(8);
    expect(report.run.results.every((result) => result.error === null)).toBe(true);
    expect(store.runs).toHaveLength(1);
  });
});
