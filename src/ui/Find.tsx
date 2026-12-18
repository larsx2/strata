import { useLayoutEffect, useMemo, useRef, useState, type SubmitEvent } from "react";
import {
  ArrowRight,
  ChevronDown,
  LayoutGrid,
  Scan,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { Criteria, Intent } from "../model/contract";
import type { IfcModel } from "../model/reader";
import { floorList, storeyName, type Report } from "../model/query";
import { displayNumber } from "./record-format";
import { ContextMenu } from "./ElementMenu";
import { classIcon } from "./class-icons";
import "./find.css";

const shortcuts = [
  ["IfcSpace", "Rooms", "room"],
  ["IfcWall", "Walls", "wall"],
  ["IfcWallStandardCase", "Standard walls", "standard wall"],
  ["IfcDoor", "Doors", "door"],
  ["IfcWindow", "Windows", "window"],
  ["IfcSlab", "Slabs", "slab"],
  ["IfcRoof", "Roofs", "roof"],
  ["IfcFurniture", "Furniture", "furniture item"],
  ["IfcColumn", "Columns", "column"],
  ["IfcBeam", "Beams", "beam"],
  ["IfcStair", "Stairs", "stair"],
  ["IfcSite", "Sites", "site"],
  ["IfcBuilding", "Buildings", "building"],
  ["IfcBuildingStorey", "Storeys", "storey"],
  ["IfcBuildingElementProxy", "Proxies", "proxy"],
  ["IfcSpatialZone", "Zones", "zone"],
  ["IfcChimney", "Chimneys", "chimney"],
] as const;

function resultHeading({ ids, criteria, issue, unknown }: Report) {
  if (!ids.length) return issue || unknown.length ? "No confirmed matches" : "No matches";
  const kind = shortcuts.find(([type]) => type === criteria.ifcClass);
  const plural = kind?.[1].toLowerCase() ?? "objects";
  return ids.length === 1
    ? `1 ${kind?.[2] ?? "object"}`
    : `${displayNumber.format(ids.length)} ${plural}`;
}

function Filters({
  model,
  criteria,
  classes,
}: {
  model: IfcModel;
  criteria: Criteria;
  classes: string[];
}) {
  const methods = useMemo(() => {
    const options = new Set<string>();
    for (const quantities of model.netFloorAreas.values()) {
      for (const q of quantities) options.add(q.method ?? "Unspecified");
    }
    return [...options];
  }, [model]);
  return (
    <div className="find-fields">
      <label>
        IFC class
        <select
          key={criteria.ifcClass}
          name="ifcClass"
          defaultValue={criteria.ifcClass ?? "IfcSpace"}
        >
          <option value="*">All classes</option>
          {classes.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Storey
        <select name="storey" defaultValue={criteria.storey ?? ""}>
          <option value="">All storeys</option>
          {floorList(model).map((f) => (
            <option key={f.id} value={`#${f.id}`}>
              {f.name} #{f.id}
            </option>
          ))}
          <option>Unassigned</option>
        </select>
      </label>
      <label>
        Recorded use
        <input name="use" maxLength={256} placeholder="Meeting" defaultValue={criteria.use} />
      </label>
      <label>
        Net area above (m²)
        <input name="minArea" type="number" step="any" min="0" defaultValue={criteria.minArea} />
      </label>
      <label>
        Property
        <input
          name="property"
          maxLength={256}
          placeholder="FireRating"
          defaultValue={criteria.property}
        />
      </label>
      <label>
        Equals
        <input name="value" maxLength={256} defaultValue={criteria.value} />
      </label>
      {methods.length > 1 && (
        <label className="find-method">
          Measurement method
          <select name="method" defaultValue={criteria.method ?? ""}>
            <option value="">Choose method</option>
            {methods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      )}
      <label className="check">
        <input name="group" type="checkbox" defaultChecked={criteria.group} />
        Group by storey
      </label>
      <button type="reset">Clear</button>
      <button className="primary">Apply filters</button>
    </div>
  );
}

export function criteriaText(model: IfcModel, c: Criteria) {
  const floor = c.storey?.startsWith("#") ? storeyName(model, Number(c.storey.slice(1))) : c.storey;
  return [
    c.ifcClass === "*" ? "All classes" : c.ifcClass,
    floor ?? "All storeys",
    c.name && `Name: ${c.name}`,
    c.use && `Use: ${c.use}`,
    c.property && `${c.property}${c.value ? " = " + c.value : ""}`,
    c.minArea !== undefined && `Net > ${c.minArea} m²`,
    c.method && `Method: ${c.method}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export interface FindProps {
  model: IfcModel;
  run: (request: Intent, source?: "browse" | "isolate-class") => void;
  resultsOnly: boolean;
  canIsolate: boolean;
  drawableClasses: readonly string[];
  toggleResults: () => void;
  unavailable: ReadonlySet<string> | undefined;
  report: Report;
  classes: string[];
  search: (text: string) => void;
}

export function Find({
  model,
  classes,
  report,
  run,
  search,
  unavailable,
  resultsOnly,
  canIsolate,
  drawableClasses,
  toggleResults,
}: FindProps) {
  const [menu, setMenu] = useState<{ type: string; title: string; x: number; y: number } | null>(
    null,
  );
  const { criteria, ids } = report;
  const { ifcClass, ...scope } = criteria;
  const name = useRef<HTMLInputElement>(null);
  const filters = useRef<HTMLDetailsElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [allClasses, setAllClasses] = useState(false);
  const [closing, setClosing] = useState(false);
  const heading = useRef<HTMLDivElement>(null);
  const previousTop = useRef<number | null>(null);
  function toggleClasses() {
    const animate = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    previousTop.current = animate ? heading.current!.getBoundingClientRect().top : null;
    setClosing(animate && allClasses);
    setAllClasses(!allClasses);
  }
  useLayoutEffect(() => {
    const top = previousTop.current;
    previousTop.current = null;
    if (top === null) return;
    const head = heading.current!;
    const content = [head, head.closest("form")!.nextElementSibling!];
    for (const el of content) {
      for (const animation of el.getAnimations()) {
        if (animation.id === "class-toggle") animation.cancel();
      }
    }
    const offset = top - head.getBoundingClientRect().top;
    const easing = getComputedStyle(head).getPropertyValue("--glide");
    for (const el of content) {
      const movement = el.animate(
        [{ transform: `translateY(${offset}px)` }, { transform: "none" }],
        {
          id: "class-toggle",
          duration: allClasses ? 320 : 260,
          easing,
        },
      );
      if (!allClasses && el === head) movement.onfinish = () => setClosing(false);
    }
  }, [allClasses]);
  useLayoutEffect(() => {
    name.current!.value = criteria.search ?? criteria.name ?? "";
  }, [criteria]);
  const types = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of model.objects.values())
      counts.set(item.ifcClass, (counts.get(item.ifcClass) ?? 0) + 1);
    const known: {
      type: string;
      title: string;
      icon: ReturnType<typeof classIcon>;
      count: number;
    }[] = shortcuts
      .filter(([type]) => counts.has(type))
      .map(([type, title]) => {
        const count = counts.get(type)!;
        counts.delete(type);
        return {
          type,
          title,
          icon: classIcon(type),
          count,
        };
      });
    for (const type of classes) {
      const count = counts.get(type);
      if (count)
        known.push({
          type,
          title: type.replace(/^Ifc/, "").replace(/([a-z])([A-Z])/g, "$1 $2"),
          icon: classIcon(type),
          count,
        });
    }
    return known;
  }, [model, classes]);
  const cards = types.slice(0, 6);
  const active = types.find((option) => option.type === ifcClass);
  if (!allClasses && active && !cards.includes(active)) cards[5] = active;
  const namedType = ids.length > 0 && shortcuts.some(([type]) => type === ifcClass);

  function card({ type, title, count, icon }: (typeof types)[number]) {
    const disabled = unavailable?.has(type);
    return (
      <button
        key={type}
        type="button"
        disabled={disabled}
        title={
          disabled
            ? `Switch to ${type === "IfcSpace" ? "Interior" : "Exterior"} to see ${title.toLowerCase()}`
            : `Show all ${type} objects`
        }
        aria-pressed={ifcClass === type}
        onClick={() => browse(type)}
        onContextMenu={(event) => {
          if (disabled || count === model.objects.size || !drawableClasses.includes(type)) return;
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          setMenu({ type, title, x: event.clientX || rect.left, y: event.clientY || rect.bottom });
        }}
      >
        {icon}
        {title} <span>{displayNumber.format(count)}</span>
      </button>
    );
  }

  function browse(type: string, source: "browse" | "isolate-class" = "browse") {
    filters.current!.open = false;
    run({ action: "list", criteria: { ifcClass: type } }, source);
  }
  function apply(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!expanded) {
      search(name.current!.value.trim());
      return;
    }
    const form = new FormData(e.currentTarget);
    const next: Criteria = { ifcClass: "*" };
    for (const key of [
      "ifcClass",
      "storey",
      "name",
      "use",
      "property",
      "value",
      "method",
    ] as const) {
      const value = form.get(key);
      if (typeof value === "string" && value.trim()) next[key] = value.trim();
    }
    const minimum = form.get("minArea");
    if (minimum) next.minArea = Number(minimum);
    if (form.has("group")) next.group = true;
    filters.current!.open = false;
    run({ action: "list", criteria: next });
  }
  return (
    <form
      role="search"
      onSubmit={apply}
      onReset={() =>
        browse(classes.includes("IfcSpace") && !unavailable?.has("IfcSpace") ? "IfcSpace" : "*")
      }
    >
      <div className="find-search">
        <Search />
        <input
          ref={name}
          type="search"
          name="name"
          aria-label={expanded ? "Filter by name" : "Search model"}
          placeholder={expanded ? "Filter by name" : "Search name, class or #ID"}
          onChange={(e) => {
            if (!expanded) search(e.currentTarget.value);
          }}
          maxLength={256}
        />
        {!expanded && criteria.search ? (
          <button
            type="button"
            aria-label="Clear search"
            title="Clear search"
            onClick={() => {
              search("");
              name.current!.focus();
            }}
          >
            <X />
          </button>
        ) : (
          <button aria-label="Search" title={expanded ? "Apply filters" : "Search all objects"}>
            <ArrowRight />
          </button>
        )}
      </div>
      <div className="class-heading">
        <button
          type="button"
          aria-pressed={ifcClass === "*" && ids.length === model.objects.size}
          title="Clear search and filters"
          onClick={() => browse("*")}
        >
          <LayoutGrid /> All objects ({displayNumber.format(model.objects.size)})
        </button>
        {types.length > 6 && (
          <button type="button" aria-expanded={allClasses} onClick={toggleClasses}>
            {allClasses ? "Show fewer" : `Show all ${classes.length} classes`} <ChevronDown />
          </button>
        )}
      </div>
      <div className="find-types" role="group" aria-label="Browse by type">
        {cards.map(card)}
        {(allClasses || closing) && (
          <div className="extra-types" inert={closing}>
            {types.slice(6).map(card)}
          </div>
        )}
      </div>
      {menu && (
        <ContextMenu target={menu} label={`Actions for ${menu.title}`} close={() => setMenu(null)}>
          <div>
            <span>{menu.title}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setMenu(null);
              browse(menu.type, "isolate-class");
            }}
          >
            <Scan />
            Isolate class
          </button>
        </ContextMenu>
      )}
      <div className="result-head" ref={heading}>
        <div aria-live="polite">
          <h2>{resultHeading(report)}</h2>
          <p className="criteria">{criteriaText(model, namedType ? scope : criteria)}</p>
        </div>
        {!expanded && (
          <button
            type="button"
            className="isolate-results"
            aria-label="Isolate results"
            title={resultsOnly ? "Exit isolation" : "Show only matching objects"}
            disabled={!resultsOnly && !canIsolate}
            aria-pressed={resultsOnly}
            onClick={toggleResults}
          >
            <Scan /> Isolate
          </button>
        )}
        <details
          className="filters"
          ref={filters}
          onToggle={(e) => setExpanded(e.currentTarget.open)}
        >
          <summary>
            <SlidersHorizontal /> Filters
          </summary>
          {expanded && <Filters model={model} criteria={criteria} classes={classes} />}
        </details>
      </div>
    </form>
  );
}
