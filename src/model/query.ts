import type { Criteria } from "./contract";
import type { IfcModel, IfcIdentity } from "./reader";

const lower = (s: string) => s.trim().toLowerCase();
const floorName = (s: string) =>
  lower(s)
    .replace(/^0+[\s._-]+(?=ground)/, "")
    .replace(/storey|story/g, "floor")
    .replace(/[\s_]|-(?!\d)/g, "");

export function storeyName(model: IfcModel, id: number | null | undefined) {
  if (id == null) return "Unassigned";
  return model.objects.get(id)?.name || `#${id}`;
}

export function floorList(model: IfcModel) {
  return [...model.spatial.values()]
    .filter((item) => item.ifcClass === "IfcBuildingStorey")
    .toSorted(
      (a, b) => (model.elevations.get(a.id) ?? Infinity) - (model.elevations.get(b.id) ?? Infinity),
    );
}

export function areaOf(model: IfcModel, id: number, method?: string): number | null {
  const quantities = model.netFloorAreas.get(id);
  const candidates = method
    ? quantities?.filter((q) => (q.method ?? "Unspecified") === method)
    : quantities;
  if (!candidates?.length) return null;
  const first = candidates[0]!;
  if (candidates.some((q) => q.squareMetres !== first.squareMetres || q.method !== first.method))
    return null;
  return first.squareMetres;
}

export function effectiveFacts(model: IfcModel, id: number, property: string) {
  const key = lower(property);
  const facts = (model.properties.get(id) ?? []).filter(
    (p) => lower(p.name) === key || lower(`${p.set}.${p.name}`) === key,
  );
  return facts.filter(
    (p) =>
      p.source === "occurrence" ||
      !facts.some(
        (other) => other.set === p.set && other.name === p.name && other.source === "occurrence",
      ),
  );
}

export function isRoomQuery(criteria: Criteria) {
  return criteria.ifcClass?.trim().toLowerCase() === "ifcspace";
}

export function namesOf(item: IfcIdentity) {
  const names = item.name ? [item.name] : [];
  if (item.longName) names.push(item.longName);
  return names;
}

interface Group {
  storeyId: number | null;
  total: number | null;
  count: number;
  missing: number;
}
// Free-text browser search is distinct from the assistant's strict name filter.
type FindCriteria = Criteria & { search?: string };
export interface Report {
  criteria: FindCriteria;
  ids: number[];
  total: number | null;
  missing: number;
  groups: Group[];
  unknown: number[];
  excluded: number[];
  issue?: string;
}

function matchesUse(recorded: string, requested: string) {
  const wanted = lower(requested);
  const value = lower(recorded);
  if (wanted === value) return true;
  return (
    /^(meeting|meeting room|conference room)$/.test(wanted) &&
    /^(meeting|meeting room|conference room)$/.test(value)
  );
}

type Reason = "property" | "use" | "area" | "method";

export interface Level {
  storeyId: number | null;
  matches: number;
  // Known subtotal of the matches; null when no match has a comparable area.
  total: number | null;
  missing: number;
  unassessed: { id: number; reason: Reason }[];
  ids: number[];
}

export interface Comparison {
  report: Report;
  levels: Level[];
  leaders: number[];
}

// Rank storeys by their exact known subtotal. Ties return every leader; no known subtotal on any
// storey returns none. The unassigned bucket is reported but never leads.
export function compareStoreys(model: IfcModel, criteria: Criteria): Comparison {
  const reasons = new Map<number, Reason>();
  const levels = new Map<number | null, Level>();
  const report = evaluate(model, criteria, reasons, (floor) => {
    const add = (storeyId: number | null) =>
      levels.set(storeyId, {
        storeyId,
        matches: 0,
        total: null,
        missing: 0,
        unassessed: [],
        ids: [],
      });
    if (floor !== undefined) add(floor);
    else {
      for (const level of floorList(model)) add(level.id);
      add(null);
    }
  });
  const levelOf = (id: number) => levels.get(model.storeys.get(id) ?? null)!;
  for (const { storeyId, count, total, missing } of report.groups)
    Object.assign(levels.get(storeyId)!, { matches: count, total, missing });
  for (const id of report.ids) levelOf(id).ids.push(id);
  for (const id of report.unknown) levelOf(id).unassessed.push({ id, reason: reasons.get(id)! });
  let best = -Infinity;
  let leaders: number[] = [];
  for (const { storeyId, total } of levels.values()) {
    if (storeyId === null || total === null || total < best) continue;
    if (total > best) leaders = [];
    best = total;
    leaders.push(storeyId);
  }
  return { report, levels: [...levels.values()], leaders };
}

export function query(model: IfcModel, input: FindCriteria): Report {
  return evaluate(model, input);
}

function evaluate(
  model: IfcModel,
  input: FindCriteria,
  reasons?: Map<number, Reason>,
  onScope?: (floor: number | null | undefined) => void,
): Report {
  const criteria = { ifcClass: "IfcSpace", ...input };
  const report: Report = {
    criteria,
    ids: [],
    groups: [],
    total: null,
    missing: 0,
    unknown: [],
    excluded: [],
  };
  function unassessed(id: number, reason: Reason) {
    report.unknown.push(id);
    reasons?.set(id, reason);
  }
  const { ifcClass, storey, name, use, property, value, minArea } = criteria;
  let floor: number | undefined;
  if (storey && storey !== "Unassigned") {
    const target = storey.trim();
    if (/^#\d+$/.test(target)) {
      const item = model.spatial.get(Number(target.slice(1)));
      if (item?.ifcClass === "IfcBuildingStorey") floor = item.id;
    } else {
      const label = floorName(target);
      for (const item of model.spatial.values()) {
        if (item.ifcClass !== "IfcBuildingStorey" || !item.name || floorName(item.name) !== label)
          continue;
        if (floor !== undefined) {
          report.issue = `Several storeys match “${storey}”. Choose a storey by ID.`;
          return report;
        }
        floor = item.id;
      }
    }
    if (floor === undefined) {
      report.issue = `Storey “${storey}” not found in this file.`;
      return report;
    }
    criteria.storey = `#${floor}`;
  }
  onScope?.(storey === "Unassigned" ? null : floor);
  const groups = new Map<number | null, Group>();
  const kind = lower(ifcClass);
  const filterName = name && lower(name);
  const search = criteria.search && lower(criteria.search);
  const methods = new Set<string>();
  for (const item of model.objects.values()) {
    const { id } = item;
    const level = model.storeys.get(id) ?? null;
    if (kind !== "*" && lower(item.ifcClass) !== kind) continue;
    if (storey && level !== (floor ?? null)) continue;
    if (filterName && !namesOf(item).some((n) => lower(n).includes(filterName))) continue;
    if (
      search &&
      !`#${id}`.includes(search) &&
      !lower(item.ifcClass).includes(search) &&
      !namesOf(item).some((n) => lower(n).includes(search))
    )
      continue;
    if (property) {
      const facts = effectiveFacts(model, id, property);
      if (!facts.length) {
        unassessed(id, "property");
        continue;
      }
      if (value && !facts.some((p) => lower(p.value) === lower(value))) {
        report.excluded.push(id);
        continue;
      }
    }
    if (use) {
      const uses = model.uses.get(id);
      if (uses?.length !== 1) {
        unassessed(id, "use");
        continue;
      }
      if (!matchesUse(uses[0]!, use)) {
        report.excluded.push(id);
        continue;
      }
    }
    const quantities = model.netFloorAreas.get(id);
    if (!criteria.method && quantities) {
      for (const q of quantities) methods.add(q.method ?? "Unspecified");
    }
    const area = areaOf(model, id, criteria.method);
    if (minArea !== undefined) {
      if (area === null) {
        unassessed(id, "area");
        continue;
      }
      if (area <= minArea) {
        report.excluded.push(id);
        continue;
      }
    }
    report.ids.push(id);
    const group = groups.get(level) ?? {
      storeyId: level,
      count: 0,
      total: null,
      missing: 0,
    };
    group.count++;
    if (item.ifcClass === "IfcSpace") {
      if (area === null) {
        report.missing++;
        group.missing++;
      } else {
        report.total = (report.total ?? 0) + area;
        group.total = (group.total ?? 0) + area;
      }
    }
    groups.set(level, group);
  }
  if (methods.size > 1) {
    report.total = null;
    for (const group of groups.values()) group.total = null;
    report.issue =
      "Different measurement methods. Choose a consistent area convention before comparing or adding these rooms.";
    if (minArea !== undefined) {
      // Only the area comparison is indeterminate. Preserve other definite exclusions.
      const { minArea: _, ...scope } = criteria;
      const candidates = evaluate(model, scope);
      if (reasons) {
        for (const id of candidates.ids) {
          // A method choice only helps if at least one convention gives a usable area.
          const usable = model.netFloorAreas
            .get(id)
            ?.some((q) => areaOf(model, id, q.method ?? "Unspecified") !== null);
          reasons.set(id, usable ? "method" : "area");
        }
      }
      report.unknown = candidates.unknown.concat(candidates.ids);
      report.excluded = candidates.excluded;
      report.ids = [];
      groups.clear();
    }
  }
  report.groups = [...groups.values()];
  return report;
}
