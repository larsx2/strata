import { useMemo, useState } from "react";
import { ChevronRight, Check, Crown, EyeOff } from "lucide-react";
import type { Appearance, Intent } from "../model/contract";
import type { IfcModel } from "../model/reader";
import {
  compareStoreys,
  isRoomQuery,
  storeyName,
  type Comparison,
  type Level,
} from "../model/query";
import { areaText, displayNumber, label, metric } from "./record-format";
import { Tree } from "./Tree";
import { Find, type FindProps } from "./Find";
import { classIcon } from "./class-icons";
import "./comparison.css";

interface RecordsProps {
  model: IfcModel;
  view: Appearance;
  run: (request: Intent, source?: "browse" | "isolate-class") => void;
}

function Rows({
  ids,
  method,
  model,
  view,
  run,
}: {
  ids: readonly number[];
  method?: string | undefined;
} & RecordsProps) {
  const [limit, setLimit] = useState(80);
  const visible = ids.slice(0, limit);
  if (view.selected !== null && ids.indexOf(view.selected) >= limit) visible.unshift(view.selected);
  return (
    <>
      {visible.map((id) => {
        const item = model.objects.get(id)!;
        const level = storeyName(model, model.storeys.get(id));
        const hidden = view.hidden.has(id) || (view.isolated && !view.isolated.has(id));
        return (
          <button
            className="room"
            key={id}
            aria-pressed={view.selected === id}
            data-element={id}
            onClick={() => run({ action: "focus", id })}
          >
            {hidden ? <EyeOff aria-label="Hidden" /> : classIcon(item.ifcClass)}
            <span>
              {label(model, id)}
              <small>
                {level} · {metric(model, id, undefined, method) ?? item.ifcClass}
              </small>
            </span>
            <code>#{id}</code>
            {view.selected === id && <Check />}
          </button>
        );
      })}
      {ids.length > limit && (
        <button onClick={() => setLimit(limit + 80)}>Show more ({ids.length - limit} left)</button>
      )}
    </>
  );
}

const reasons = {
  use: "with unknown use",
  area: "with unknown area",
  method: "needing a measurement method",
  property: "without the property",
} as const;
const listFormat = new Intl.ListFormat("en");
const plural = (n: number, one: string, many = `${one}s`) =>
  `${displayNumber.format(n)} ${n === 1 ? one : many}`;

function LevelRow({
  level,
  leader,
  scale,
  ...props
}: { level: Level; leader: boolean; scale: number; method: string | undefined } & RecordsProps) {
  const { model } = props;
  const { storeyId, matches, total, missing, unassessed, ids } = level;
  const byReason = Map.groupBy(unassessed, (u) => u.reason);
  const facts = [
    matches ? plural(matches, "match", "matches") : "No matches",
    missing > 0 && `${displayNumber.format(missing)} without area`,
    ...[...byReason].map(([reason, items]) => `${items.length} ${reasons[reason]}`),
  ].filter(Boolean);
  const head = (
    <>
      <span className="level-name">
        {storeyName(model, storeyId)}
        {leader && (
          <span className="level-badge">
            <Crown aria-hidden="true" /> Most known area
          </span>
        )}
      </span>
      <span className="level-area">
        {total === null ? (matches ? "Unknown" : "None") : areaText(total)}
      </span>
      <span className="level-bar" aria-hidden="true">
        <i
          style={{
            inlineSize: `${scale && total ? (total / scale) * 100 : 0}%`,
          }}
        />
      </span>
      <small className="level-facts">{facts.join(", ")}</small>
    </>
  );
  const attributes = {
    "data-storey": storeyId ?? "unassigned",
    "data-leader": leader || undefined,
  };
  if (!ids.length && !unassessed.length)
    return (
      <li {...attributes}>
        <div className="level-head">{head}</div>
      </li>
    );
  return (
    <li {...attributes}>
      <details open={leader}>
        <summary className="level-head">
          <ChevronRight className="level-toggle" aria-hidden="true" />
          {head}
        </summary>
        <div className="level-body">
          {ids.length > 0 && <Rows {...props} ids={ids} />}
          {[...byReason].map(([reason, items]) => (
            <details key={reason} className="level-unresolved">
              <summary>
                {items.length} {reasons[reason]}
              </summary>
              <Rows {...props} ids={items.map((u) => u.id)} />
            </details>
          ))}
        </div>
      </details>
    </li>
  );
}

function StoreyComparison({ comparison, ...props }: { comparison: Comparison } & RecordsProps) {
  const { model } = props;
  const { levels, leaders } = comparison;
  const scale = Math.max(0, ...levels.map((l) => l.total ?? 0));
  const best = levels.find((l) => l.storeyId === leaders[0]);
  const names = listFormat.format(leaders.map((id) => storeyName(model, id)));
  const unresolved = levels.reduce((n, l) => n + l.unassessed.length, 0);
  const missing = levels.reduce((n, l) => n + l.missing, 0);
  const unassigned = levels.find((l) => l.storeyId === null && l.total !== null);
  const caveats = [
    unresolved > 0 && plural(unresolved, "unresolved candidate"),
    missing > 0 && plural(missing, "match", "matches") + " without area",
    unassigned && `${areaText(unassigned.total)} on no storey`,
  ].filter((c): c is string => !!c);
  return (
    <section className="comparison" aria-label="Storey comparison">
      <div className="comparison-verdict">
        {best ? (
          <p>
            <span>{leaders.length > 1 ? `Tied: ${names}` : names}</span>
            <strong>{areaText(best.total)}</strong>
            <small>
              {leaders.length > 1 ? "each" : plural(best.ids.length, "match", "matches")}
            </small>
          </p>
        ) : (
          <p>
            <span>No storey leads</span>
            <small>
              {comparison.report.issue
                ? "Areas are not comparable yet."
                : "No storey has a known qualifying area."}
            </small>
          </p>
        )}
        <p className="comparison-note">
          {best ? "Ranked by recorded net area only. " : ""}
          {caveats.length
            ? `Not counted: ${listFormat.format(caveats)}. Inspect them before drawing conclusions.`
            : "Every candidate was assessed."}
        </p>
      </div>
      <ol>
        {levels.map((level) => (
          <LevelRow
            key={level.storeyId ?? "unassigned"}
            {...props}
            level={level}
            scale={scale}
            leader={level.storeyId !== null && leaders.includes(level.storeyId)}
            method={comparison.report.criteria.method}
          />
        ))}
      </ol>
    </section>
  );
}

export function Results({
  report,
  classes,
  search,
  unavailable,
  resultsOnly,
  canIsolate,
  drawableClasses,
  toggleResults,
  ...props
}: RecordsProps & FindProps) {
  const { model, run } = props;
  const { criteria, ids, unknown, excluded, missing, total, issue, groups } = report;
  // Only an explicit grouped room query compares storeys; free-text search never does.
  // Computed once per report, so selecting a row does not rerun the query.
  const comparison = useMemo(() => {
    if (!criteria.group || !isRoomQuery(criteria) || criteria.search) return null;
    const result = compareStoreys(model, criteria);
    return result.levels.length ? result : null;
  }, [model, criteria]);
  return (
    <section className="results" aria-label="Query results">
      <Find
        model={model}
        report={report}
        classes={classes}
        run={run}
        search={search}
        unavailable={unavailable}
        resultsOnly={resultsOnly}
        canIsolate={canIsolate}
        drawableClasses={drawableClasses}
        toggleResults={toggleResults}
      />
      <div className="result-body">
        {issue && <p>{issue}</p>}
        {!ids.length && (
          <div className="find-empty">
            {!issue && (
              <p>
                {unknown.length
                  ? "Some objects lack the data needed to check these filters."
                  : "Try part of a name or choose another type."}
              </p>
            )}
            <button onClick={() => run({ action: "list", criteria: { ifcClass: "*" } })}>
              Show all objects
            </button>
          </div>
        )}
        {total !== null && (
          <p>
            {areaText(total)} {missing || unknown.length ? "known subtotal" : "net floor area"}
          </p>
        )}
        {missing > 0 && (missing !== ids.length || total !== null) && (
          <p>
            {missing} missing or unresolved {missing === 1 ? "area" : "areas"}
          </p>
        )}
        {comparison && <StoreyComparison {...props} comparison={comparison} />}
        {!comparison &&
          groups.length > 0 &&
          (criteria.group || (groups.length > 1 && total !== null)) && (
            <dl className="groups">
              {groups.map((g) => (
                <div key={g.storeyId ?? "none"}>
                  <dt>
                    {storeyName(model, g.storeyId)} · {g.count}
                  </dt>
                  <dd>
                    {g.total !== null && areaText(g.total)}
                    {g.missing > 0 && `${g.total === null ? "" : " · "}${g.missing} missing`}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        {ids.length > 0 && <Tree {...props} report={report} />}
        {!comparison && unknown.length > 0 && (
          <details>
            <summary>{unknown.length} unassessed</summary>
            <p>
              Missing or conflicting evidence. Inspect the source values before drawing conclusions.
            </p>
            <Rows {...props} ids={unknown} method={criteria.method} />
          </details>
        )}
        {excluded.length > 0 && (
          <details>
            <summary>{excluded.length} excluded by filters</summary>
            <Rows {...props} ids={excluded} method={criteria.method} />
          </details>
        )}
      </div>
    </section>
  );
}
