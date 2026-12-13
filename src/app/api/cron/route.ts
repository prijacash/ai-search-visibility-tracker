import { authorizeCron } from "../../../lib/cron-auth";
import { runVisibilityCheck } from "../../../lib/runner";
import { activeStoreKind } from "../../../lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!authorizeCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const report = await runVisibilityCheck();
    const successful = report.run.results.filter((result) => result.error === null);
    const mentioned = successful.filter((result) => result.mentioned).length;
    return Response.json({
      ok: true,
      mode: report.mode,
      persisted: report.persisted,
      warning: report.warning,
      runId: report.run.id,
      ranAt: report.run.ranAt,
      path: report.filePath,
      engines: report.run.engines,
      storage: activeStoreKind(),
      searchBaseline: report.run.searchBaseline,
      grounding: report.run.grounding,
      groundingNote: report.run.groundingNote,
      mentioned,
      total: successful.length,
      errors: report.run.results.length - successful.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Check failed";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
