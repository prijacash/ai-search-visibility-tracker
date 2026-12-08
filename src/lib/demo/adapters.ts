import type { EngineAdapter } from "../engines/types";
import type { TrackerConfig } from "../types";
import { ENGINE_LABELS, ENGINE_ORDER } from "../types";
import { synthesizeDemoAnswer } from "./synthesize";

export function createDemoAdapters(config: TrackerConfig, ranAt: string): EngineAdapter[] {
  return ENGINE_ORDER.map((id) => ({
    id,
    label: ENGINE_LABELS[id],
    simulated: true,
    isConfigured: () => true,
    async ask({ question }) {
      const found = config.questions.find((item) => item.text === question) ?? {
        id: "ad-hoc",
        text: question,
      };
      return synthesizeDemoAnswer({ config, question: found, engine: id, ranAt });
    },
  }));
}
