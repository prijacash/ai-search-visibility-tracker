import { runVisibilityCheck } from "../src/lib/runner";

async function main() {
  const report = await runVisibilityCheck();
  const successful = report.run.results.filter((result) => result.error === null);
  const mentioned = successful.filter((result) => result.mentioned).length;
  const errors = report.run.results.length - successful.length;

  console.log(
    report.mode === "demo"
      ? "Mode: demo (no engine API keys set; answers are simulated)"
      : "Mode: live",
  );
  console.log(`Business: ${report.run.business.name}`);
  console.log(
    `Engines: ${report.run.engines.join(", ")}${report.mode === "demo" ? " (simulated)" : ""}`,
  );
  console.log(report.persisted ? `Saved: ${report.filePath}` : "Saved: no");
  if (report.warning) console.log(report.warning);
  console.log(`Mentioned: ${mentioned}/${successful.length || report.run.results.length}`);
  console.log(`Errors: ${errors}`);
  console.log(
    report.run.searchBaseline
      ? "AI-search baseline: yes (Gemini answers used Google Search grounding)"
      : `AI-search baseline: no (${report.run.grounding})`,
  );
  if (report.run.groundingNote) console.log(report.run.groundingNote);

  const samples = report.run.results.filter((result) => result.error).slice(0, 3);
  for (const result of samples) {
    console.log(`  ${result.engine} / ${result.questionId}: ${result.error}`);
  }

  if (!report.persisted) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Check failed";
  console.error(message);
  process.exitCode = 1;
});
