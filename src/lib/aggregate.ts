import { summarizeGrounding } from "./grounding";
import { isTrackedBusiness, normalizeName } from "./mention";
import type {
  Aggregates,
  CompetitorRow,
  DatePoint,
  EngineId,
  EngineStat,
  InvisibleQuestion,
  Question,
  QuestionResult,
  VisibilityRun,
} from "./types";
import { ENGINE_LABELS, ENGINE_ORDER } from "./types";

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function successful(result: QuestionResult): boolean {
  return result.error === null;
}

export function prepareRuns(runs: VisibilityRun[]): VisibilityRun[] {
  const groups = new Map<string, VisibilityRun[]>();
  for (const run of runs) {
    const day = run.ranAt.slice(0, 10);
    const list = groups.get(day) ?? [];
    list.push(run);
    groups.set(day, list);
  }

  const merged: VisibilityRun[] = [];
  for (const [day, list] of groups) {
    const ordered = [...list].sort((a, b) => a.ranAt.localeCompare(b.ranAt));
    const latest = ordered[ordered.length - 1];
    const byKey = new Map<string, QuestionResult>();
    for (const run of ordered) {
      for (const result of run.results) {
        byKey.set(`${result.questionId}:${result.engine}`, result);
      }
    }
    const engines = ENGINE_ORDER.filter((engine) =>
      [...byKey.values()].some((result) => result.engine === engine),
    );
    const draft = {
      ...latest,
      id: `${latest.mode}-${day}`,
      engines,
      results: [...byKey.values()],
    };
    merged.push({ ...draft, ...summarizeGrounding(draft) });
  }

  return merged.sort((a, b) => a.ranAt.localeCompare(b.ranAt));
}

export function aggregateRuns(runs: VisibilityRun[], questions: Question[] = []): Aggregates {
  const ordered = [...runs].sort((a, b) => a.ranAt.localeCompare(b.ranAt));
  const days = new Map<string, VisibilityRun[]>();
  for (const run of ordered) {
    const day = run.ranAt.slice(0, 10);
    const list = days.get(day) ?? [];
    list.push(run);
    days.set(day, list);
  }

  const series: DatePoint[] = [];
  for (const [date, dayRuns] of days) {
    const results = dayRuns.flatMap((run) => run.results).filter(successful);
    if (results.length === 0) continue;
    const mentioned = results.filter((result) => result.mentioned).length;
    const byEngine: DatePoint["byEngine"] = {};
    for (const engine of ENGINE_ORDER) {
      const engineResults = results.filter((result) => result.engine === engine);
      if (engineResults.length === 0) continue;
      byEngine[engine] = {
        mentioned: engineResults.filter((result) => result.mentioned).length,
        total: engineResults.length,
      };
    }
    series.push({
      date,
      mentioned,
      total: results.length,
      mentionRate: mentioned / results.length,
      byEngine,
    });
  }

  const allResults = ordered.flatMap((run) =>
    run.results.filter(successful).map((result) => ({ result, run })),
  );
  const competitorCounts = new Map<string, { name: string; appearances: number }>();
  for (const { result, run } of allResults) {
    const seen = new Set<string>();
    for (const business of result.businesses) {
      if (isTrackedBusiness(business.name, business.url, run.business)) continue;
      const key = normalizeName(business.name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const current = competitorCounts.get(key) ?? { name: business.name, appearances: 0 };
      current.appearances += 1;
      competitorCounts.set(key, current);
    }
  }

  const competitors: CompetitorRow[] = [...competitorCounts.values()]
    .map((row) => ({
      name: row.name,
      appearances: row.appearances,
      share: allResults.length === 0 ? 0 : row.appearances / allResults.length,
    }))
    .sort((a, b) => b.appearances - a.appearances || a.name.localeCompare(b.name));

  const engines: EngineStat[] = ENGINE_ORDER.flatMap((engine) => {
    const results = allResults.map((item) => item.result).filter((result) => result.engine === engine);
    if (results.length === 0) return [];
    const mentionedResults = results.filter((result) => result.mentioned);
    return [
      {
        engine,
        label: ENGINE_LABELS[engine],
        mentioned: mentionedResults.length,
        total: results.length,
        mentionRate: mentionedResults.length / results.length,
        averagePosition: average(
          mentionedResults
            .map((result) => result.position)
            .filter((position): position is number => position !== null),
        ),
      },
    ];
  });

  const questionOrder = new Map(questions.map((question, index) => [question.id, index]));
  const byQuestion = new Map<
    string,
    { question: string; items: Array<{ result: QuestionResult; ranAt: string }> }
  >();
  for (const run of ordered) {
    for (const result of run.results) {
      const current = byQuestion.get(result.questionId) ?? { question: result.question, items: [] };
      current.items.push({ result, ranAt: run.ranAt });
      byQuestion.set(result.questionId, current);
    }
  }

  const invisible: InvisibleQuestion[] = [];
  for (const [questionId, group] of byQuestion) {
    const ok = group.items.filter((item) => successful(item.result));
    if (ok.length === 0 || ok.some((item) => item.result.mentioned)) continue;
    const latestRanAt = group.items.reduce((latest, item) => (item.ranAt > latest ? item.ranAt : latest), "");
    invisible.push({
      questionId,
      question: group.question,
      answers: group.items
        .filter((item) => item.ranAt === latestRanAt)
        .map((item) => ({
          engine: item.result.engine,
          ranAt: item.ranAt,
          answer: item.result.answer,
          citedUrls: item.result.citedUrls,
          businesses: item.result.businesses,
          error: item.result.error,
        }))
        .sort(
          (a, b) => ENGINE_ORDER.indexOf(a.engine) - ENGINE_ORDER.indexOf(b.engine),
        ),
    });
  }
  invisible.sort(
    (a, b) =>
      (questionOrder.get(a.questionId) ?? 1000) - (questionOrder.get(b.questionId) ?? 1000) ||
      a.question.localeCompare(b.question),
  );

  const latestPoint = series[series.length - 1];
  const firstPoint = series[0];
  const latestRun = ordered[ordered.length - 1];
  const latestPositions =
    latestRun?.results
      .filter((result) => successful(result) && result.mentioned && result.position !== null)
      .map((result) => result.position as number) ?? [];

  return {
    latestMentionRate: latestPoint?.mentionRate ?? 0,
    change: latestPoint && firstPoint ? latestPoint.mentionRate - firstPoint.mentionRate : 0,
    averagePosition: average(latestPositions),
    questionCount: questions.length || byQuestion.size,
    series,
    competitors,
    engines,
    invisible,
  };
}

export function engineIdsIn(runs: VisibilityRun[]): EngineId[] {
  const present = new Set(runs.flatMap((run) => run.results.map((result) => result.engine)));
  return ENGINE_ORDER.filter((engine) => present.has(engine));
}
