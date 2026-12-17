import { memo } from "react";
import { ChevronDown, ChevronRight, Ellipsis, Scan, X } from "lucide-react";
import type { Appearance, Intent } from "../model/contract";
import type { Drawing } from "../model/drawing.worker";
import { areaOf, storeyName } from "../model/query";
import type { PropertyFact } from "../model/reader";
import { areaText, label, metres } from "./record-format";
import type { isometric } from "./isometric";
import "./inspector.css";

type Preview = NonNullable<ReturnType<typeof isometric>>;
const Geometry = memo(function Geometry({ preview }: { preview: Preview }) {
  const { spans, viewBox, faces, sampled } = preview;
  return (
    <figure className="selection-geometry">
      <div className="selection-projection">
        <svg viewBox={viewBox} role="img" aria-label="Isometric view of selected geometry">
          {faces.map(({ path, fill }, i) => (
            <path key={i} d={path} fill={fill} stroke={fill} vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <svg viewBox="0 0 56 52" aria-hidden="true">
          <path d="M28 13V31L44 40M28 31L12 40" fill="none" stroke="currentColor" />
          <text x="28" y="10">
            Y
          </text>
          <text x="49" y="47">
            X
          </text>
          <text x="7" y="47">
            Z
          </text>
        </svg>
        {sampled && <small>Sampled preview</small>}
      </div>
      <figcaption>
        Geometry · world bounds
        <dl>
          {(["x", "y", "z"] as const).map((axis) => (
            <div key={axis}>
              <dt>{axis.toUpperCase()}</dt>
              <dd>{metres.format(spans[axis])} m</dd>
            </div>
          ))}
        </dl>
      </figcaption>
    </figure>
  );
});

const Properties = memo(function Properties({ facts }: { facts: readonly PropertyFact[] }) {
  return (
    <details>
      <summary>
        Properties · {facts.length}
        <ChevronDown />
      </summary>
      {Array.from(
        Map.groupBy(facts, (fact) => fact.set),
        ([set, group]) => (
          <div className="selection-properties" key={set}>
            <h3>{set}</h3>
            <dl>
              {group.map((fact, i) => (
                <div key={i}>
                  <dt>{fact.name}</dt>
                  <dd>
                    {fact.value} {fact.unit}
                    <small>
                      {fact.source} #{fact.id}
                    </small>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ),
      )}
    </details>
  );
});

interface InspectorProps {
  drawing: Drawing;
  view: Appearance;
  run: (intent: Intent) => void;
  clear: () => void;
  drawable: boolean;
  outsideCut: boolean;
  preview: Preview | null;
  actions: (id: number, x: number, y: number) => void;
  toggleIsolation: () => void;
}

export function Inspector({
  drawing,
  view,
  run,
  clear,
  drawable,
  outsideCut,
  preview,
  actions,
  toggleIsolation,
}: InspectorProps) {
  const id = view.selected;
  if (id === null) return null;
  const { model } = drawing;
  const item = model.objects.get(id)!;
  const areas = model.netFloorAreas.get(id);
  const facts = model.properties.get(id);
  const contents = model.contents.get(id);
  const parent = model.enclosing.get(id);
  const storey = model.storeys.get(id);

  function related(target: number, relation: "parent" | "content") {
    return (
      <button
        className="selection-link"
        key={target}
        aria-label={`Inspect ${relation} #${target}`}
        onClick={() => run({ action: "inspect", id: target })}
      >
        <span>
          {label(model, target)}
          <small>
            {model.objects.get(target)!.ifcClass} #{target}
          </small>
        </span>
        <ChevronRight />
      </button>
    );
  }

  return (
    <section
      aria-label="Selection"
      aria-live="polite"
      className="selection"
      onContextMenu={(event) => {
        if (
          !(
            event.target instanceof Element &&
            event.target.closest(".selection-heading, .selection-geometry")
          )
        )
          return;
        event.preventDefault();
        actions(id, event.clientX, event.clientY);
      }}
    >
      <div className="selection-heading">
        <h2>{label(model, id)}</h2>
        <button
          aria-label="Element actions"
          aria-haspopup="dialog"
          title="Element actions"
          onClick={(event) => {
            const { left, bottom } = event.currentTarget.getBoundingClientRect();
            actions(id, left, bottom);
          }}
        >
          <Ellipsis />
        </button>
        <button aria-label="Clear selection" title="Clear selection" onClick={clear}>
          <X />
        </button>
      </div>
      {!drawable && <p>No drawable geometry. This record cannot be framed.</p>}
      {view.hidden.has(id) ? <p>Hidden from view.</p> : outsideCut && <p>Outside this cut.</p>}
      {preview && (
        <div className="preview-frame">
          <Geometry preview={preview} />
          <button
            className="preview-isolate"
            title={view.isolated ? "Show surroundings (I)" : "Isolate selection (I)"}
            aria-label={view.isolated ? "Show surroundings" : "Isolate"}
            aria-pressed={!!view.isolated}
            aria-keyshortcuts="I"
            onClick={toggleIsolation}
          >
            <Scan />
            {view.isolated ? "Restore" : "Isolate"}
          </button>
        </div>
      )}
      <dl className="selection-record">
        <dt>Class</dt>
        <dd>{item.ifcClass}</dd>
        <dt>STEP ID</dt>
        <dd>#{id}</dd>
        <dt>GlobalId</dt>
        <dd>
          <code>{item.globalId ?? "Unknown"}</code>
        </dd>
        <dt>Storey</dt>
        <dd>{storeyName(model, storey)}</dd>
        {model.materials.has(id) && (
          <>
            <dt>Material</dt>
            <dd>{model.materials.get(id)?.join(", ")}</dd>
          </>
        )}
        {item.ifcClass === "IfcSpace" && (
          <>
            <dt>Recorded use</dt>
            <dd>{model.uses.get(id)?.join(" / ") ?? "Unknown"}</dd>
            <dt>Net floor area</dt>
            <dd>{areaText(areaOf(model, id))}</dd>
          </>
        )}
      </dl>
      {areas?.map((q) => (
        <p className="selection-quantity" key={`${q.relationshipId}:${q.setId}:${q.quantityId}`}>
          NetFloorArea #{q.quantityId} · {q.value} {q.unit?.label}
          <small>
            {q.unit ? `${q.unit.source} unit #${q.unit.id}` : "unit unknown"} · set #{q.setId} ·
            relation #{q.relationshipId} · {q.method ?? "method unspecified"}
          </small>
        </p>
      ))}
      {parent !== undefined && (
        <div className="selection-parent">
          <h3>Parent</h3>
          {related(parent, "parent")}
        </div>
      )}
      {!!contents?.length && (
        <details open>
          <summary>
            Contents · {contents.length}
            <ChevronDown />
          </summary>
          {contents.map((obj) => related(obj.id, "content"))}
        </details>
      )}
      {!!facts?.length && <Properties facts={facts} />}
    </section>
  );
}
