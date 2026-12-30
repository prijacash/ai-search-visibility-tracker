import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { normalizeRun } from "../grounding";
import type { VisibilityRun } from "../types";
import type { RunStore } from "./types";

function isRun(value: unknown): value is VisibilityRun {
  if (!value || typeof value !== "object") return false;
  const run = value as Partial<VisibilityRun>;
  return run.version === 1 && typeof run.ranAt === "string" && Array.isArray(run.results);
}

export class JsonFileRunStore implements RunStore {
  constructor(private readonly directory = path.join(process.cwd(), "data", "runs")) {}

  async listRuns(): Promise<VisibilityRun[]> {
    if (!existsSync(this.directory)) return [];
    const files = readdirSync(this.directory)
      .filter((file) => file.endsWith(".json"))
      .sort();
    const runs: VisibilityRun[] = [];
    for (const file of files) {
      try {
        const parsed = JSON.parse(readFileSync(path.join(this.directory, file), "utf8")) as unknown;
        if (isRun(parsed)) runs.push(normalizeRun(parsed));
      } catch (error) {
        const message = error instanceof Error ? error.message : "unknown error";
        console.warn(`Skipping unreadable run file ${file}: ${message}`);
      }
    }
    return runs.sort((a, b) => a.ranAt.localeCompare(b.ranAt));
  }

  async saveRun(run: VisibilityRun): Promise<string> {
    mkdirSync(this.directory, { recursive: true });
    const filename = `${run.id}.json`;
    writeFileSync(path.join(this.directory, filename), `${JSON.stringify(run, null, 2)}\n`, "utf8");
    return path.posix.join("data", "runs", filename);
  }
}
