import { createDemoAdapters } from "../demo/adapters";
import type { RunMode, TrackerConfig } from "../types";
import { geminiAdapter } from "./gemini";
import { anthropicAdapter, openaiAdapter, perplexityAdapter } from "./stubs";
import type { EngineAdapter } from "./types";

const LIVE_ADAPTERS: EngineAdapter[] = [
  geminiAdapter,
  perplexityAdapter,
  openaiAdapter,
  anthropicAdapter,
];

export function resolveEngines(
  config: TrackerConfig,
  ranAt: string,
): { mode: RunMode; engines: EngineAdapter[] } {
  const live = LIVE_ADAPTERS.filter((engine) => engine.isConfigured());
  if (live.length === 0) {
    return { mode: "demo", engines: createDemoAdapters(config, ranAt) };
  }
  return { mode: "live", engines: live };
}
