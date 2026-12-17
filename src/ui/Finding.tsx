import { useState } from "react";
import type { Finding } from "../assistant/investigation";
import type { IfcModel } from "../model/reader";
import type { Intent } from "../model/contract";
import { areaOf, storeyName } from "../model/query";
import { label, areaText } from "./record-format";
import { criteriaText } from "./Records";

export function findingText(model: IfcModel, f: Finding) {
  const answer = conclusion(model, f);
  if (!("criteria" in f)) return answer;
  return [
    answer,
    f.missing ? `${f.missing} matched without a usable area.` : "",
    f.unknown.length ? `${f.unknown.length} unassessed.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function conclusion(model: IfcModel, f: Finding): string {
  switch (f.kind) {
    case "refuse":
      return "I couldn’t establish a supported read for that question. Try a count, room area or storey comparison.";
    case "unsupported":
      return "I couldn’t verify that result. Try narrowing the question or check the filters in Find.";
    case "choices":
      return "Which occurrence did you mean?";
    case "inspect":
    case "area": {
      const id = f.ids[0]!;
      const item = model.objects.get(id)!;
      const location = storeyName(model, model.storeys.get(id));
      const area = item.ifcClass === "IfcSpace" ? ` · ${areaText(f.value)}` : "";
      return `${label(model, id)} · ${item.ifcClass} #${id} · ${location}${area}`;
    }
    case "count":
      return `${f.ids.length} ${f.unknown.length ? "confirmed " : ""}${f.ids.length === 1 ? "match" : "matches"}.`;
    case "total":
      return f.value === null ? "No known net area." : `${areaText(f.value)} known subtotal.`;
    case "leaders": {
      if (!f.leaders.length) return "No storey has a known qualifying area.";
      const names = f.leaders.map((id) => `${storeyName(model, id)} (#${id})`).join(", ");
      return `${names} · ${areaText(f.value)}${f.leaders.length > 1 ? " each" : ""} — highest known subtotal.`;
    }
  }
}

function Links({
  ids,
  model,
  run,
  reasons,
  method,
}: {
  ids: number[];
  model: IfcModel;
  run: (intent: Intent) => void;
  reasons?: Map<number, string>;
  method?: string | undefined;
}) {
  const [limit, setLimit] = useState(12);
  return (
    <>
      {ids.slice(0, limit).map((id) => (
        <button
          key={id}
          data-source={reasons ? "unknown" : "match"}
          onClick={() => run({ action: "inspect", id })}
        >
          <span>
            {label(model, id)}
            <small>
              {storeyName(model, model.storeys.get(id))}{" "}
              {reasons
                ? `· ${reasons.get(id)} unknown`
                : model.objects.get(id)?.ifcClass === "IfcSpace"
                  ? `· ${areaText(areaOf(model, id, method))}`
                  : ""}
            </small>
          </span>
          <code>#{id}</code>
        </button>
      ))}
      {ids.length > limit && <button onClick={() => setLimit(limit + 12)}>Show more</button>}
    </>
  );
}

export function FindingCard({
  finding: f,
  model,
  run,
}: {
  finding: Finding;
  model: IfcModel;
  run: (intent: Intent) => void;
}) {
  const report = "criteria" in f ? f : null;
  const props = { model, run, method: "method" in f ? f.method : report?.criteria.method };
  const leaders = new Set(report?.leaders);
  const shown =
    report?.kind === "leaders"
      ? report.ids.filter((id) => leaders.has(model.storeys.get(id) ?? -1))
      : null;
  return (
    <section
      className="investigation-result"
      data-kind={f.kind}
      data-reads={f.reads}
      data-value={"value" in f ? String(f.value) : undefined}
      data-leaders={report?.leaders.join(",")}
    >
      <small>
        {f.provider && `${f.provider} · `}
        {f.reads} local {f.reads === 1 ? "read" : "reads"}
      </small>
      <p>{findingText(model, f)}</p>
      {report ? (
        <>
          <small>{criteriaText(model, report.criteria)}</small>
          <details>
            <summary>Evidence</summary>
            <div className="answer-model">
              {shown && shown.length > 0 && (
                <small>
                  {shown.length} {shown.length === 1 ? "match" : "matches"} on leading{" "}
                  {leaders.size === 1 ? "storey" : "storeys"}
                </small>
              )}
              <Links {...props} ids={shown ?? report.ids} />
              {shown && shown.length < report.ids.length && (
                <>
                  <small>Other matches</small>
                  <Links
                    {...props}
                    ids={report.ids.filter((id) => !leaders.has(model.storeys.get(id) ?? -1))}
                  />
                </>
              )}
              {report.unknown.length > 0 && (
                <>
                  <small>{report.unknown.length} unassessed</small>
                  <Links {...props} ids={report.unknown} reasons={report.reasons} />
                </>
              )}
            </div>
          </details>
          <button
            className="open-report"
            onClick={() => run({ action: "list", criteria: { ...report.criteria, group: true } })}
          >
            View results
          </button>
        </>
      ) : (
        "ids" in f && (
          <div className="answer-model">
            <Links {...props} ids={f.ids} />
          </div>
        )
      )}
    </section>
  );
}
