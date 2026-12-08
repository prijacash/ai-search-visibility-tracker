import { mkdirSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buildSampleRuns } from "../src/lib/demo/history";

const directory = path.join(process.cwd(), "data", "runs");
mkdirSync(directory, { recursive: true });

for (const file of readdirSync(directory)) {
  if (file.startsWith("sample-") && file.endsWith(".json")) {
    unlinkSync(path.join(directory, file));
  }
}

const runs = buildSampleRuns();
for (const run of runs) {
  writeFileSync(path.join(directory, `${run.id}.json`), `${JSON.stringify(run, null, 2)}\n`, "utf8");
}

console.log(`Wrote ${runs.length} fictional sample runs to data/runs.`);
