import { hasAnyEngineKey, loadConfig } from "./config";
import { resolveEngines } from "./engines/registry";
import type { EngineAdapter } from "./engines/types";
import { EngineRequestError } from "./http";
import { summarizeGrounding } from "./grounding";
import { analyzeVisibility } from "./mention";
import { getStore, type RunStore } from "./storage";
import type { Question, QuestionResult, RunMode, TrackerConfig, VisibilityRun } from "./types";

export interface CheckReport {
  mode: RunMode;
  run: VisibilityRun;
  persisted: boolean;
  filePath: string | null;
  warning: string | null;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function liveDelayMs(): number {
  const raw = process.env.CHECK_DELAY_MS;
  if (raw === undefined || raw.trim() === "") return 300;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : 300;
}

function errorResult(question: Question, engine: QuestionResult["engine"], message: string): QuestionResult {
  return {
    questionId: question.id,
    question: question.text,
    engine,
    answer: "",
    mentioned: false,
    position: null,
    citedUrls: [],
    businesses: [],
    match: null,
    grounded: false,
    groundingNote: null,
    error: message,
  };
}

function isReadOnly(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  return code === "EROFS" || code === "EPERM" || code === "EACCES" || code === "ENOTSUP";
}

const READ_ONLY_WARNING =
  "The run was computed but not stored. This filesystem is read-only, which is what happens on Vercel. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY so cron can save to Postgres, or run npm run check on a machine with a writable disk.";

export async function runVisibilityCheck(options?: {
  now?: Date;
  store?: RunStore;
  config?: TrackerConfig;
  engines?: EngineAdapter[];
  mode?: RunMode;
}): Promise<CheckReport> {
  const now = options?.now ?? new Date();
  const config = options?.config ?? loadConfig();
  const ranAt = now.toISOString();
  const resolved = options?.engines
    ? {
        engines: options.engines,
        mode: options.mode ?? (options.engines.every((engine) => engine.simulated) ? "demo" : "live"),
      }
    : resolveEngines(config, ranAt);

  const results: QuestionResult[] = [];
  for (const engine of resolved.engines) {
    let fatal: string | null = null;
    for (const question of config.questions) {
      if (fatal) {
        results.push(errorResult(question, engine.id, fatal));
        continue;
      }
      try {
        const answer = await engine.ask({ question: question.text });
        const analysis = analyzeVisibility({
          answer: answer.answer,
          citedUrls: answer.citedUrls,
          businesses: answer.businesses,
          profile: config.business,
        });
        results.push({
          questionId: question.id,
          question: question.text,
          engine: engine.id,
          answer: analysis.answer,
          mentioned: analysis.mentioned,
          position: analysis.position,
          citedUrls: analysis.citedUrls,
          businesses: analysis.businesses,
          match: analysis.match,
          grounded: answer.grounded,
          groundingNote: answer.groundingNote,
          error: null,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown engine error";
        if (error instanceof EngineRequestError && error.fatal) fatal = message;
        results.push(errorResult(question, engine.id, message));
      }
      if (!engine.simulated && liveDelayMs() > 0) {
        await delay(liveDelayMs());
      }
    }
  }

  const draft = {
    version: 1 as const,
    id: ranAt.replace(/[:.]/g, "-"),
    ranAt,
    mode: resolved.mode,
    business: config.business,
    engines: resolved.engines.map((engine) => engine.id),
    results,
  };
  const run: VisibilityRun = { ...draft, ...summarizeGrounding(draft) };

  const store = options?.store ?? getStore();
  try {
    const filePath = await store.saveRun(run);
    return { mode: resolved.mode, run, persisted: true, filePath, warning: null };
  } catch (error) {
    if (!isReadOnly(error)) throw error;
    return { mode: resolved.mode, run, persisted: false, filePath: null, warning: READ_ONLY_WARNING };
  }
}

export function demoModeActive(): boolean {
  return !hasAnyEngineKey();
}
