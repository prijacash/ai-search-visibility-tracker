import { MentionChart } from "./mention-chart";
import { formatFullDate, formatPercent, formatPosition, formatSignedPoints, hostLabel } from "../lib/format";
import type { Banner, Question, QuestionResult, TrackerConfig, VisibilityRun } from "../lib/types";
import type { Aggregates } from "../lib/types";
import { ENGINE_LABELS, ENGINE_ORDER } from "../lib/types";

function cell(result: QuestionResult | undefined): { state: string; label: string; detail?: string } {
  if (!result) return { state: "empty", label: "—" };
  if (result.error) return { state: "error", label: "Error", detail: result.error };
  if (!result.mentioned) return { state: "miss", label: "Miss" };
  if (result.position) return { state: "hit", label: `#${result.position}` };
  return { state: "hit", label: "Yes" };
}

function Snapshot({
  run,
  questions,
}: {
  run: VisibilityRun | null;
  questions: Question[];
}) {
  if (!run) return <p className="empty">No runs yet.</p>;
  const engines = ENGINE_ORDER.filter((engine) => run.results.some((result) => result.engine === engine));
  const known = new Set(questions.map((question) => question.id));
  const extras = run.results
    .filter((result) => !known.has(result.questionId))
    .map((result) => ({ id: result.questionId, text: result.question }));
  const uniqueExtras = [...new Map(extras.map((question) => [question.id, question])).values()];
  const rows = [...questions, ...uniqueExtras];

  return (
    <div className="table-scroll">
      <table className="data-table snapshot">
        <caption>
          Latest snapshot, {formatFullDate(run.ranAt)}. A number is the business&apos;s place in that answer.
          Miss means it was not named.
        </caption>
        <thead>
          <tr>
            <th scope="col">Question</th>
            {engines.map((engine) => (
              <th key={engine} scope="col">{ENGINE_LABELS[engine]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((question) => (
            <tr key={question.id}>
              <th scope="row">{question.text}</th>
              {engines.map((engine) => {
                const result = run.results.find(
                  (item) => item.questionId === question.id && item.engine === engine,
                );
                const view = cell(result);
                return (
                  <td key={engine} data-state={view.state} title={view.detail}>
                    {view.label}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Dashboard({
  config,
  banner,
  aggregates,
  runs,
}: {
  config: TrackerConfig;
  banner: Banner;
  aggregates: Aggregates;
  runs: VisibilityRun[];
}) {
  const { business } = config;
  const latest = runs[runs.length - 1] ?? null;
  const direction = aggregates.change > 0.005 ? "up" : aggregates.change < -0.005 ? "down" : "flat";
  const topCompetitors = aggregates.competitors.slice(0, 8);
  const hiddenCompetitors = aggregates.competitors.length - topCompetitors.length;
  const demo = banner.tone !== "live";

  return (
    <main className="page">
      <header className="masthead">
        <p className="kicker">AI search visibility</p>
        <h1>{business.name}</h1>
        <p className="meta">
          {business.city}, {business.region}
          <span aria-hidden="true"> · </span>
          {business.category}
          <span aria-hidden="true"> · </span>
          {hostLabel(business.website)}
        </p>
      </header>

      <div className="banner" data-tone={banner.tone} data-testid="mode-banner">
        <strong>{banner.title}</strong>
        <p>{banner.body}</p>
      </div>

      <dl className="stats">
        <div>
          <dt>Latest mention rate</dt>
          <dd>{formatPercent(aggregates.latestMentionRate)}</dd>
          <p>Share of answers on {latest ? formatFullDate(latest.ranAt) : "the latest run"} that name the business.</p>
        </div>
        <div>
          <dt>Since the first week</dt>
          <dd data-direction={direction}>{formatSignedPoints(aggregates.change)}</dd>
          <p>Change in mention rate across {runs.length} saved week{runs.length === 1 ? "" : "s"}.</p>
        </div>
        <div>
          <dt>Average position</dt>
          <dd>{formatPosition(aggregates.averagePosition)}</dd>
          <p>Where it sits in the latest answers that mention it. 1 is the first name.</p>
        </div>
        <div>
          <dt>Invisible questions</dt>
          <dd>{aggregates.invisible.length}</dd>
          <p>Of {aggregates.questionCount} tracked questions, these never name the business.</p>
        </div>
      </dl>

      <section className="card" aria-labelledby="trend-heading">
        <div className="section-head">
          <h2 id="trend-heading">Mention rate over time</h2>
          <p>Share of successful answers that mention the business, by week. Thin lines are individual engines.</p>
        </div>
        <MentionChart series={aggregates.series} />
      </section>

      <div className="split">
        <section className="card" aria-labelledby="competitors-heading">
          <div className="section-head">
            <h2 id="competitors-heading">Competitor leaderboard</h2>
            <p>How often each other business shows up in an answer. The tracked studio is excluded.</p>
          </div>
          {topCompetitors.length === 0 ? (
            <p className="empty">No other businesses were extracted.</p>
          ) : (
            <ol className="bars">
              {topCompetitors.map((row) => (
                <li key={row.name}>
                  <div className="bar-label">
                    <span>{row.name}</span>
                    <span>{row.appearances} answer{row.appearances === 1 ? "" : "s"} · {formatPercent(row.share)}</span>
                  </div>
                  <div className="bar-track" aria-hidden="true">
                    <div className="bar-fill" style={{ width: `${Math.max(row.share * 100, 3)}%` }} />
                  </div>
                </li>
              ))}
            </ol>
          )}
          {hiddenCompetitors > 0 ? <p className="more">{hiddenCompetitors} more not shown.</p> : null}
        </section>

        <section className="card" aria-labelledby="engines-heading">
          <div className="section-head">
            <h2 id="engines-heading">Per-engine breakdown</h2>
            <p>Across every saved run. {demo ? "Sample engines are simulated, not live API calls." : "Only engines with a saved answer are listed."}</p>
          </div>
          {aggregates.engines.length === 0 ? (
            <p className="empty">No engine results yet.</p>
          ) : (
            <ul className="engines">
              {aggregates.engines.map((engine) => (
                <li key={engine.engine}>
                  <div className="engine-name">
                    <span>{engine.label}</span>
                    {demo ? <span className="pill">Sample</span> : null}
                  </div>
                  <strong>{formatPercent(engine.mentionRate)}</strong>
                  <p>
                    {engine.mentioned} of {engine.total} answers
                    {engine.averagePosition !== null ? ` · avg position ${formatPosition(engine.averagePosition)}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card" aria-labelledby="invisible-heading">
        <div className="section-head">
          <h2 id="invisible-heading">Invisible questions</h2>
          <p>
            Questions where the business never appears in a successful answer. Open one to read the latest
            answers and the URLs they cited.
          </p>
        </div>
        {aggregates.invisible.length === 0 ? (
          <p className="empty">The business shows up at least once for every tracked question.</p>
        ) : (
          <div className="questions">
            {aggregates.invisible.map((item) => (
              <details key={item.questionId}>
                <summary>
                  <span>{item.question}</span>
                  <span className="summary-meta">Latest answers</span>
                </summary>
                <div className="answers">
                  {item.answers.map((answer) => (
                    <article key={answer.engine}>
                      <header>
                        <strong>{ENGINE_LABELS[answer.engine]}</strong>
                        <time dateTime={answer.ranAt}>{formatFullDate(answer.ranAt)}</time>
                      </header>
                      {answer.error ? <p className="error-text">{answer.error}</p> : null}
                      {answer.answer ? <p className="prose">{answer.answer}</p> : null}
                      {answer.businesses.length > 0 ? (
                        <p className="named">
                          Named: {answer.businesses.map((business) => business.name).join(", ")}
                        </p>
                      ) : null}
                      {answer.citedUrls.length > 0 ? (
                        <ul className="citations">
                          {answer.citedUrls.map((url) => (
                            <li key={url}>
                              <a href={url} rel="noreferrer" target="_blank">{url}</a>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="muted">No cited URLs.</p>
                      )}
                    </article>
                  ))}
                </div>
              </details>
            ))}
          </div>
        )}
      </section>

      <section className="card" aria-labelledby="snapshot-heading">
        <div className="section-head">
          <h2 id="snapshot-heading">Latest run</h2>
          <p>Every tracked question on the newest snapshot{demo ? ", using sample answers" : ""}.</p>
        </div>
        <Snapshot run={latest} questions={config.questions} />
      </section>

      <footer className="colophon">
        <p>
          A mention is a case-insensitive match on the business name, an alias, or its domain, with a small
          allowance for typos. Run <code>npm run check</code> to add a week. Edit <code>config/business.json</code> to
          change the studio or the questions.
        </p>
      </footer>
    </main>
  );
}
