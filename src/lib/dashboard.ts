import { cache } from "react";
import { aggregateRuns, prepareRuns } from "./aggregate";
import { hasAnyEngineKey, loadConfig } from "./config";
import { buildSampleRuns } from "./demo/history";
import { getStore } from "./storage";
import type { Banner, VisibilityRun } from "./types";

function bannerFor(usingLive: boolean, keysPresent: boolean): Banner {
  if (usingLive) {
    return {
      tone: "live",
      title: "Live runs",
      body: "These charts use recorded engine answers only. The fictional sample history is hidden so it does not skew the trend.",
    };
  }
  if (keysPresent) {
    return {
      tone: "waiting",
      title: "No live run yet",
      body: "API keys are set, but nothing has been recorded. The charts below are still the fictional sample. Run npm run check to save a real snapshot.",
    };
  }
  return {
    tone: "demo",
    title: "Demo data",
    body: "No engine API keys are set. Cedar & Tide Massage is a fictional studio in Westminster, CA. Every competitor, answer, and chart point on this page is sample data, so you can use the tracker before spending anything.",
  };
}

async function readStoredRuns(): Promise<{ runs: VisibilityRun[]; warning: string | null }> {
  try {
    return { runs: await getStore().listRuns(), warning: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Saved runs could not be read.";
    return { runs: [], warning: message };
  }
}

export const getDashboard = cache(async () => {
  const config = loadConfig();
  const storedRead = await readStoredRuns();
  const stored = storedRead.runs;
  const source = stored.length > 0 ? stored : buildSampleRuns(config);
  const live = source.filter((run) => run.mode === "live");
  const usingLive = live.length > 0;
  const selected = usingLive ? live : source.filter((run) => run.mode === "demo");
  const runs = prepareRuns(selected.length > 0 ? selected : source);
  return {
    config,
    runs,
    banner: bannerFor(usingLive, hasAnyEngineKey()),
    aggregates: aggregateRuns(runs, config.questions),
    storageWarning: storedRead.warning,
  };
});
