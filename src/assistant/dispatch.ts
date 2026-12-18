import type { Appearance, Criteria, Intent } from "../model/contract";
import type { IfcModel } from "../model/reader";
import { areaOf, effectiveFacts, namesOf, query, storeyName, type Report } from "../model/query";
import { parseIntent } from "./intent";

export function initialView(): Appearance {
  return {
    hidden: new Set(),
    isolated: null,
    highlighted: new Set(),
    dimmed: false,
    colored: false,
    separated: false,
    cutaway: false,
    selected: null,
  };
}

export type Outcome =
  | { kind: "message"; message: string }
  | {
      kind: "choices";
      ids: number[];
      message: string;
      action: "inspect" | "focus";
      property?: string;
    }
  | { kind: "confirm"; criteria: Criteria; message: string }
  | { kind: "report"; report: Report; message: string }
  | { kind: "display"; view: Appearance; ids: number[]; message: string; camera?: "fit" | "focus" };

function message(text: string): Outcome {
  return { kind: "message", message: text };
}
function display(view: Appearance, ids: number[], text: string, camera?: "fit" | "focus"): Outcome {
  return { kind: "display", view, ids, message: text, ...(camera ? { camera } : {}) };
}

function lookup(model: IfcModel, id: number, property?: string) {
  const item = model.objects.get(id)!;
  const key = property?.trim().toLowerCase();
  if (!key) return `${item.name ?? "Unnamed"} · ${item.ifcClass} #${id}`;
  if (key === "name") return item.name ?? "Unknown name";
  if (key === "storey") return storeyName(model, model.storeys.get(id));
  if (item.ifcClass === "IfcSpace" && (key === "use" || key === "room use")) {
    const uses = model.uses.get(id);
    if (!uses?.length) return `No recorded room use for #${id}.`;
    if (uses.length > 1) return `Conflicting room uses for #${id}: ${uses.join("; ")}.`;
    return `Room use for #${id}: ${uses[0]}`;
  }
  if (
    ["netfloorarea", "area", "net floor area", "qto_spacebasequantities.netfloorarea"].includes(key)
  ) {
    const area = areaOf(model, id);
    return area === null
      ? `Net floor area unknown for #${id}.`
      : `#${id} · ${area} m² net floor area`;
  }
  const facts = effectiveFacts(model, id, key);
  return (
    facts.map((p) => `${p.set}.${p.name}: ${p.value} ${p.unit ?? ""} (#${p.id})`).join("; ") ||
    `No recorded ${property} for #${id}.`
  );
}

export function canSeparate(model: IfcModel) {
  return new Set(model.elevations.values()).size > 1;
}

function list(model: IfcModel, criteria: Criteria): Outcome {
  const report = query(model, criteria);
  const { ids, unknown, excluded, issue } = report;
  if (
    !ids.length &&
    !issue &&
    criteria.use &&
    unknown.length &&
    !excluded.length &&
    unknown.every((id) => !model.uses.get(id)?.length)
  ) {
    const { use, ...rest } = criteria;
    return {
      kind: "confirm",
      message: `No recorded room use for ${unknown.length} spaces. Search names instead? This cannot confirm use.`,
      criteria: { ...rest, name: criteria.name ?? use },
    };
  }
  let text = ids.length ? `${ids.length} matches` : "No matches";
  if (unknown.length)
    text = ids.length
      ? `${text} · ${unknown.length} unassessed`
      : `Insufficient evidence for ${unknown.length} candidates`;
  return { kind: "report", report, message: issue ?? text };
}

function resolve(
  model: IfcModel,
  view: Appearance,
  intent: Intent,
): { ids: number[]; unknown?: number[] } | string {
  if (intent.criteria) {
    const criteria = { ifcClass: "*", ...intent.criteria };
    if (criteria.use || criteria.minArea !== undefined)
      criteria.ifcClass = intent.criteria.ifcClass ?? "IfcSpace";
    const result = query(model, criteria);
    if (result.issue) return result.issue;
    if ((intent.action === "focus" || intent.action === "inspect") && criteria.name) {
      const target = criteria.name.toLowerCase();
      const exact = result.ids.filter((id) =>
        namesOf(model.objects.get(id)!).some((n) => n.toLowerCase() === target),
      );
      if (exact.length) return { ids: exact, unknown: result.unknown };
    }
    return result;
  }
  const id = intent.id ?? view.selected;
  if (id === null) return "Choose an object first.";
  if (!model.objects.has(id)) return `#${id} is not in this model.`;
  if (intent.target !== "storey") return { ids: [id] };
  const level = model.storeys.get(id);
  if (level === undefined) return "No storey is assigned. Choose another object.";
  return {
    ids: [...model.storeys].filter(([, floor]) => floor === level).map(([object]) => object),
  };
}

export function dispatch(model: IfcModel, view: Appearance, input: unknown): Outcome {
  let intent: Intent;
  try {
    intent = parseIntent(input);
  } catch {
    return message("Unsupported request. Strata only reads the model and changes its display.");
  }
  switch (intent.action) {
    case "list":
      return list(model, intent.criteria ?? {});
    case "reset":
      return display(initialView(), [], "View reset.", "fit");
    case "color":
      return display(
        { ...view, colored: !view.colored },
        [],
        view.colored ? "Class colors off." : "Colored by IFC class.",
      );
    case "separate": {
      if (!canSeparate(model))
        return message("Separation requires two storeys with distinct elevations.");
      let status = view.separated ? "Original placements restored." : "Storeys separated.";
      if (view.isolated)
        status += " Isolation is still active. Choose Exit isolation to see the other storeys.";
      return display({ ...view, separated: !view.separated }, [], status);
    }
    default:
      break;
  }
  const result = resolve(model, view, intent);
  if (typeof result === "string") return message(result);
  const { ids } = result;
  const unassessed = result.unknown?.length;
  const first = ids[0];
  if (first === undefined)
    return message(
      unassessed
        ? `Insufficient evidence for ${unassessed} candidates.`
        : "No matching objects in this model.",
    );
  const note = unassessed ? ` ${unassessed} unassessed.` : "";
  if ((intent.action === "focus" || intent.action === "inspect") && ids.length > 1)
    return {
      kind: "choices",
      ids,
      action: intent.action,
      ...(intent.property ? { property: intent.property } : {}),
      message: "Which occurrence? Choose a storey or ID." + note,
    };
  const show = (next: Appearance, text: string, camera?: "focus") =>
    display(next, ids, text + note, camera);
  if (intent.action === "hide") {
    return show({ ...view, hidden: new Set([...view.hidden, ...ids]) }, `Hidden: ${ids.length}.`);
  }
  const targets = new Set(ids);
  const hidden = new Set(view.hidden);
  for (const id of ids) hidden.delete(id);
  const revealed = {
    ...view,
    hidden,
    isolated: view.isolated && ids.some((id) => !view.isolated?.has(id)) ? null : view.isolated,
  };
  switch (intent.action) {
    case "focus":
      return show({ ...revealed, selected: first }, lookup(model, first), "focus");
    case "inspect":
      return show({ ...revealed, selected: first }, lookup(model, first, intent.property));
    case "isolate":
      return show({ ...revealed, isolated: targets }, `Isolated ${ids.length} objects.`);
    case "highlight":
      return show({ ...revealed, highlighted: targets }, `Highlighted ${ids.length} objects.`);
    case "dim":
      return show(
        { ...revealed, highlighted: targets, dimmed: !view.dimmed },
        view.dimmed ? "Surroundings restored." : "Surroundings dimmed.",
      );
  }
}
