import { normalizeRun } from "../grounding";
import type { VisibilityRun } from "../types";
import type { RunStore } from "./types";

export const DEFAULT_RUNS_TABLE = "visibility_runs";

export interface SupabaseConfig {
  url: string;
  key: string;
  table: string;
}

export function supabaseConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): SupabaseConfig | null {
  const url = env.SUPABASE_URL?.trim() ?? "";
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (!url && !key) return null;
  if (!url || !key) {
    throw new Error(
      "Set both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or leave both empty to keep runs in local JSON files.",
    );
  }
  return {
    url: url.replace(/\/$/, ""),
    key,
    table: env.SUPABASE_RUNS_TABLE?.trim() || DEFAULT_RUNS_TABLE,
  };
}

function isPayload(value: unknown): value is VisibilityRun {
  if (!value || typeof value !== "object") return false;
  const run = value as Partial<VisibilityRun>;
  return run.version === 1 && typeof run.ranAt === "string" && Array.isArray(run.results);
}

/**
 * Postgres storage through the Supabase REST API.
 * Uses the service role key, which stays on the server and bypasses row level security.
 */
export class SupabaseRunStore implements RunStore {
  private readonly url: string;
  private readonly key: string;
  private readonly table: string;

  constructor(config: SupabaseConfig) {
    this.url = config.url;
    this.key = config.key;
    this.table = config.table;
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    return {
      apikey: this.key,
      authorization: `Bearer ${this.key}`,
      "content-type": "application/json",
      ...extra,
    };
  }

  private endpoint(query = ""): string {
    return `${this.url}/rest/v1/${encodeURIComponent(this.table)}${query}`;
  }

  async listRuns(): Promise<VisibilityRun[]> {
    const response = await fetch(this.endpoint("?select=payload&order=ran_at.asc"), {
      headers: this.headers(),
      cache: "no-store",
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      throw new Error(`Supabase could not list runs (${response.status}). ${detail}`);
    }
    const rows = (await response.json()) as Array<{ payload?: unknown }>;
    return rows
      .map((row) => row.payload)
      .filter(isPayload)
      .map((run) => normalizeRun(run))
      .sort((a, b) => a.ranAt.localeCompare(b.ranAt));
  }

  async saveRun(run: VisibilityRun): Promise<string> {
    const response = await fetch(this.endpoint(), {
      method: "POST",
      headers: this.headers({ Prefer: "resolution=merge-duplicates,return=minimal" }),
      body: JSON.stringify({
        id: run.id,
        ran_at: run.ranAt,
        mode: run.mode,
        payload: run,
      }),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300);
      throw new Error(`Supabase could not save the run (${response.status}). ${detail}`);
    }
    return `supabase://${this.table}/${run.id}`;
  }
}
