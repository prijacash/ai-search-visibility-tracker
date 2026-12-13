import type { VisibilityRun } from "../types";

/**
 * Persistence boundary for visibility runs.
 * JsonFileRunStore writes dated JSON under data/runs (local dev and demo).
 * SupabaseRunStore writes the same records to Postgres when Supabase env vars are set.
 */
export interface RunStore {
  listRuns(): Promise<VisibilityRun[]>;
  saveRun(run: VisibilityRun): Promise<string>;
}
