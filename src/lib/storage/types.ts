import type { VisibilityRun } from "../types";

/**
 * Persistence boundary for visibility runs.
 * JsonFileRunStore writes dated JSON under data/runs.
 * A later Supabase or Vercel Blob store can implement the same two methods.
 */
export interface RunStore {
  listRuns(): Promise<VisibilityRun[]>;
  saveRun(run: VisibilityRun): Promise<string>;
}
