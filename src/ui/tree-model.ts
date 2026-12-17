import type { IfcIdentity, IfcModel } from "../model/reader";

export interface TreeRow {
  item: IfcIdentity | null;
  parent: TreeRow | undefined;
  depth: number;
  children?: TreeRow[];
}

interface Hierarchy {
  byId: Map<number, TreeRow>;
  roots: TreeRow[];
  branches: Set<TreeRow>;
}

const rootClasses = ["IfcSite", "IfcBuilding", "IfcBuildingStorey"];
const spatialOrder = [...rootClasses, "IfcSpace"];

function rank(item: IfcIdentity) {
  const index = spatialOrder.indexOf(item.ifcClass);
  return index === -1 ? spatialOrder.length : index;
}

export function hierarchy({
  objects,
  enclosing,
  elevations,
}: Pick<IfcModel, "objects" | "enclosing" | "elevations">) {
  const byId = new Map<number, TreeRow>();
  const roots: TreeRow[] = [];
  const branches = new Set<TreeRow>();
  const unassigned: TreeRow = { item: null, parent: undefined, depth: 0 };
  const path: IfcIdentity[] = [];
  const visiting = new Set<number>();

  // Walk up once per edge, then attach from the top down. A repeated or missing
  // parent breaks just that edge; the rest of the path stays under Unassigned.
  for (const id of objects.keys()) {
    if (byId.has(id)) continue;
    let next: number | undefined = id;
    while (next !== undefined && objects.has(next) && !byId.has(next) && !visiting.has(next)) {
      visiting.add(next);
      path.push(objects.get(next)!);
      next = enclosing.get(next);
    }
    const top = path.at(-1)!;
    let parent =
      next !== undefined
        ? (byId.get(next) ?? unassigned)
        : rootClasses.includes(top.ifcClass)
          ? undefined
          : unassigned;
    while (path.length) {
      const item = path.pop()!;
      const row: TreeRow = { item, parent, depth: parent ? parent.depth + 1 : 0 };
      byId.set(item.id, row);
      if (parent) {
        (parent.children ??= []).push(row);
        branches.add(parent);
      } else roots.push(row);
      parent = row;
    }
    visiting.clear();
  }

  function compare(a: TreeRow, b: TreeRow) {
    const left = a.item!;
    const right = b.item!;
    // Spatial containers and rooms precede other occurrences within each level.
    return (
      rank(left) - rank(right) ||
      (elevations.get(left.id) ?? Infinity) - (elevations.get(right.id) ?? Infinity) ||
      left.id - right.id
    );
  }
  roots.sort(compare);
  if (unassigned.children) roots.push(unassigned);
  for (const branch of branches) branch.children!.sort(compare);
  return { byId, roots, branches };
}

export function matchingBranches(tree: Hierarchy, ids: readonly number[]) {
  if (ids.length === tree.byId.size) return;
  const included = new Set<TreeRow>();
  for (const id of ids) {
    for (let row = tree.byId.get(id); row && !included.has(row); row = row.parent)
      included.add(row);
  }
  return included;
}

export function visibleRows(
  tree: Hierarchy,
  expanded: ReadonlySet<TreeRow>,
  included?: ReadonlySet<TreeRow>,
) {
  const rows: TreeRow[] = [];
  const stack = tree.roots.slice().reverse();
  while (stack.length) {
    const row = stack.pop()!;
    if (included && !included.has(row)) continue;
    rows.push(row);
    if (!row.children || !expanded.has(row)) continue;
    for (let i = row.children.length - 1; i >= 0; i--) stack.push(row.children[i]!);
  }
  return rows;
}
