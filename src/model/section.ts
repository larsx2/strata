import type { Surfaces } from "./drawing";

export interface PlanShape {
  id: number;
  /** World x,z pairs in metres. Only closed paths repeat their first point. */
  paths: Float64Array[];
}

export interface FloorPlan {
  shapes: PlanShape[];
  /** World metres, or NaN when there is no placement or geometry to locate a level. */
  y: number;
}

interface Part {
  matrix: number[];
  vertices: Float32Array;
  indices: Uint32Array;
  min: number;
  max: number;
}

interface Occurrence {
  storey: number | undefined;
  layer: Surfaces["parts"][number]["layer"];
  parts: Part[];
}

const epsilon = 1e-6;

function worldY(m: number[], v: Float32Array, i: number) {
  return m[1]! * v[i]! + m[5]! * v[i + 1]! + m[9]! * v[i + 2]! + m[13]!;
}

// Without a placed level, use the most common base (within a centimetre). Prefer spaces,
// then storey-height objects over furniture, raised windows and coordination markers.
function typicalBase(objects: Map<number, Occurrence>, storey: number | null) {
  let best = 0;
  const counts = new Map<number, { base: number; count: number }>();
  for (const object of objects.values()) {
    if (storey !== null && object.storey !== storey) continue;
    let base = Infinity;
    let top = -Infinity;
    for (const part of object.parts) {
      base = Math.min(base, part.min);
      top = Math.max(top, part.max);
    }
    let rank = 1;
    if (object.layer === "space") rank = 4;
    else if (object.layer === "physical") rank = top - base >= 1.8 ? 3 : 2;
    if (rank < best) continue;
    if (rank > best) {
      counts.clear();
      best = rank;
    }
    const key = Math.round(base * 100);
    const group = counts.get(key);
    if (group) group.count++;
    else counts.set(key, { base, count: 1 });
  }
  let winner: { base: number; count: number } | undefined;
  for (const group of counts.values()) {
    if (
      !winner ||
      group.count > winner.count ||
      (group.count === winner.count && group.base < winner.base)
    )
      winner = group;
  }
  return winner?.base;
}

/** Index placed heights once; only transform x,z for edges crossed by the requested plane. */
export function createSectioner(
  { parts, buffers }: Surfaces,
  storeys: ReadonlyMap<number, number>,
  elevations: ReadonlyMap<number, number>,
  placements?: ReadonlyMap<number, number>,
): (storey: number | null, height: number) => FloorPlan {
  const objects = new Map<number, Occurrence>();
  for (const { id, layer, geometry, matrix } of parts) {
    const { vertices, indices } = buffers.get(geometry)!;
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < vertices.length; i += 6) {
      const h = worldY(matrix, vertices, i);
      min = Math.min(min, h);
      max = Math.max(max, h);
    }
    if (!(min < max)) continue;
    let object = objects.get(id);
    if (!object) {
      object = { layer, storey: storeys.get(id), parts: [] };
      objects.set(id, object);
    }
    object.parts.push({ matrix, vertices, indices, min, max });
  }

  // Elevation is optional, building-relative and in source units, not the mesh's world Y.
  const bases = new Map<number | null, number | undefined>();
  return (storey, height) => {
    if (!bases.has(storey)) {
      let base = storey === null ? undefined : placements?.get(storey);
      base ??= typicalBase(objects, storey);
      if (base === undefined && storey !== null) {
        const levels = new Set(storeys.values());
        for (const id of elevations.keys()) levels.add(id);
        if (levels.size === 1 && levels.has(storey)) base = typicalBase(objects, null);
      }
      bases.set(storey, base);
    }
    const base = bases.get(storey);
    const shapes: PlanShape[] = [];
    if (base === undefined) return { y: NaN, shapes };
    const y = base + height;
    const nodes = new Map<string, Point>();
    for (const [id, object] of objects) {
      // A wall or column on another storey may span this one. Space overlays are local.
      if (
        storey !== null &&
        object.layer === "space" &&
        object.storey !== undefined &&
        object.storey !== storey
      )
        continue;
      for (const part of object.parts) {
        if (part.min <= y + epsilon && y + epsilon < part.max) intersect(part, y, nodes);
      }
      if (!nodes.size) continue;
      const paths = chains(nodes);
      if (paths.length) shapes.push({ id, paths });
      nodes.clear();
    }
    return { y, shapes };
  };
}

interface Point {
  x: number;
  z: number;
  neighbours: Set<Point>;
}

function intersect(
  { matrix: m, vertices: v, indices }: Part,
  y: number,
  nodes: Map<string, Point>,
) {
  function edge(a: number, b: number, ay: number, by: number) {
    const t = Math.abs(ay) <= epsilon ? 0 : Math.abs(by) <= epsilon ? 1 : ay / (ay - by);
    const u = v[a]! + t * (v[b]! - v[a]!);
    const w = v[a + 1]! + t * (v[b + 1]! - v[a + 1]!);
    const h = v[a + 2]! + t * (v[b + 2]! - v[a + 2]!);
    const x = m[0]! * u + m[4]! * w + m[8]! * h + m[12]!;
    const z = m[2]! * u + m[6]! * w + m[10]! * h + m[14]!;
    // Adjacent faces often repeat vertices with different normals. Weld only the keys.
    const key = `${Math.round(x * 1e5)},${Math.round(z * 1e5)}`;
    let point = nodes.get(key);
    if (!point) {
      point = { x, z, neighbours: new Set() };
      nodes.set(key, point);
    }
    return point;
  }

  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]! * 6;
    const b = indices[i + 1]! * 6;
    const c = indices[i + 2]! * 6;
    const ay = worldY(m, v, a) - y;
    const by = worldY(m, v, b) - y;
    const cy = worldY(m, v, c) - y;
    // A half-open cut owns the bottom of each solid, never coplanar triangulation edges.
    const ab = ay > epsilon !== by > epsilon;
    const bc = by > epsilon !== cy > epsilon;
    if (!ab && !bc) continue;
    const p = ab ? edge(a, b, ay, by) : edge(a, c, ay, cy);
    const q = bc ? edge(b, c, by, cy) : edge(a, c, ay, cy);
    if (p === q) continue;
    p.neighbours.add(q);
    q.neighbours.add(p);
  }
}

function chains(nodes: Map<string, Point>) {
  const paths: Float64Array[] = [];
  function walk(start: Point) {
    while (start.neighbours.size) {
      const path = [start.x, start.z];
      let p = start;
      do {
        const next: Point = p.neighbours.values().next().value!;
        p.neighbours.delete(next);
        next.neighbours.delete(p);
        path.push(next.x, next.z);
        p = next;
      } while (p !== start && p.neighbours.size === 1);
      paths.push(new Float64Array(path));
    }
  }
  // Trace from ends and junctions first, then the remaining closed loops.
  for (const p of nodes.values()) if (p.neighbours.size !== 2) walk(p);
  for (const p of nodes.values()) walk(p);
  return paths;
}
