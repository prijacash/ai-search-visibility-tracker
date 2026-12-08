import type { VisibilityRun } from "../types";
import type { RunStore } from "./types";

export class MemoryRunStore implements RunStore {
  readonly runs: VisibilityRun[] = [];

  async listRuns(): Promise<VisibilityRun[]> {
    return [...this.runs].sort((a, b) => a.ranAt.localeCompare(b.ranAt));
  }

  async saveRun(run: VisibilityRun): Promise<string> {
    this.runs.push(run);
    return `memory://${run.id}`;
  }
}
