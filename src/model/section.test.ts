/// <reference types="vite-plus/client" />
import { expect, test } from "vite-plus/test";
import office from "../../fixtures/controlled/office.ifc?raw";
import house from "../../fixtures/models/Building-Architecture.ifc?raw";
import { extractSurfaces, type Surfaces } from "./drawing";
import { withIfc } from "./reader";
import { createSectioner, type FloorPlan } from "./section";
import { storeyPlacements } from "./storey-placements";

const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function mesh(points: number[][], triangles: number[]) {
  return {
    vertices: new Float32Array(points.flatMap((p) => [...p, 0, 0, 0])),
    indices: new Uint32Array(triangles),
  };
}

// The sides of a unit cube, triangulated with alternating winding.
const sides = mesh(
  [
    [0, 0, 0],
    [1, 0, 0],
    [1, 0, 1],
    [0, 0, 1],
    [0, 1, 0],
    [1, 1, 0],
    [1, 1, 1],
    [0, 1, 1],
  ],
  [0, 1, 5, 4, 5, 0, 1, 2, 6, 1, 5, 6, 2, 3, 7, 6, 7, 2, 3, 0, 4, 3, 7, 4],
);

function ids(plan: FloorPlan) {
  return plan.shapes.map((shape) => shape.id).toSorted((a, b) => a - b);
}

function areas(plan: FloorPlan, id: number) {
  return plan.shapes
    .find((shape) => shape.id === id)!
    .paths.map((path) => {
      expect(path.at(-2)).toBe(path[0]);
      expect(path.at(-1)).toBe(path[1]);
      let sum = 0;
      for (let i = 2; i < path.length; i += 2) {
        sum += path[i - 2]! * path[i + 1]! - path[i]! * path[i - 1]!;
      }
      return Math.abs(sum) / 2;
    });
}

test("preserves nested contours, shared placements, unassigned and spanning elements", () => {
  const outer = [0, 0, 4, 0, 0, 8, 0, 0, -6, 0, 0, 0, 8, 10, -3, 1];
  const inner = [1, 0, 0, 0, 0, 8, 0, 0, 0, 0, 1, 0, 3, 10, -2, 1];
  const surfaces: Surfaces = {
    buffers: new Map([[1, sides]]),
    parts: [
      { geometry: 1, id: 7, layer: "physical", matrix: outer },
      { geometry: 1, id: 7, layer: "physical", matrix: inner },
      { geometry: 1, id: 8, layer: "physical", matrix: inner },
      { geometry: 1, id: 9, layer: "space", matrix: outer },
    ],
  };
  const section = createSectioner(
    surfaces,
    new Map([
      [7, 1],
      [9, 1],
    ]),
    new Map(),
    new Map([[2, 14]]),
  );
  const upper = section(2, 1.2);
  expect(upper.y).toBeCloseTo(15.2);
  expect(ids(upper)).toEqual([7, 8]);
  expect(areas(upper, 7).toSorted((a, b) => a - b)).toEqual([
    expect.closeTo(1),
    expect.closeTo(24),
  ]);
  expect(areas(upper, 8)).toEqual([expect.closeTo(1)]);
  expect(section(2, 5).shapes).toEqual([]);
  expect(section(1, 1).y).toBe(11);
});

test("unassigned geometry can anchor a lone level, not an arbitrary empty storey", () => {
  const surfaces: Surfaces = {
    buffers: new Map([[1, sides]]),
    parts: [{ id: 1, layer: "physical", matrix: identity, geometry: 1 }],
  };
  const levels = new Map([[20, 20]]);
  expect(areas(createSectioner(surfaces, levels, new Map())(20, 0.3), 1)).toEqual([
    expect.closeTo(1),
  ]);
  levels.set(30, 30);
  const empty = createSectioner(surfaces, levels, new Map())(30, 0.3);
  expect(empty.shapes).toEqual([]);
  expect(empty.y).toBeNaN();
});

test("cuts sloping faces in world metres and leaves a connected open strip open", () => {
  // World (x, y, z) = (10 + 2z, 30 + x, -5 - y). The middle vertex is on the cut.
  const matrix = [0, 1, 0, 0, 0, 0, -1, 0, 2, 0, 0, 0, 10, 30, -5, 1];
  const strip = mesh(
    [
      [0, 0, 0],
      [2, 0, 2],
      [1, 1, 2],
      [0, 2, 4],
      [2, 2, 4],
    ],
    [0, 1, 2, 2, 3, 4],
  );
  const section = createSectioner(
    {
      parts: [{ id: 1, geometry: 3, matrix, layer: "physical" }],
      buffers: new Map([[3, strip]]),
    },
    new Map(),
    new Map(),
  );
  const cut = section(null, 1);
  expect(cut.y).toBe(31);
  const paths = cut.shapes[0]!.paths;
  expect(paths).toHaveLength(1);
  const path = [...paths[0]!];
  expect(path).toEqual(path[0] === 12 ? [12, -5, 14, -6, 18, -7] : [18, -7, 14, -6, 12, -5]);
});

test("shared edges appear once, coplanar diagonals and point contacts do not appear", () => {
  const face = mesh(
    [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
      [0, 1, 0],
      [1, 1, 1],
    ],
    [0, 1, 2, 2, 3, 0, 0, 1, 4, 4, 1, 0, 2, 4, 5],
  );
  const section = createSectioner(
    {
      parts: [{ id: 1, geometry: 2, layer: "physical", matrix: identity }],
      buffers: new Map([[2, face]]),
    },
    new Map(),
    new Map(),
  );
  const cut = section(null, 0);
  expect(cut.shapes[0]!.paths).toHaveLength(1);
  expect(cut.shapes[0]!.paths[0]).toHaveLength(4);
  expect(section(null, 1).shapes).toEqual([]);
});

function fromIfc(text: string) {
  return withIfc(new TextEncoder().encode(text), (model, api, handle) => {
    const surfaces = extractSurfaces(model, api, handle, () => expect.unreachable(), Infinity);
    return createSectioner(
      surfaces,
      model.storeys,
      model.elevations,
      storeyPlacements(api, handle),
    );
  });
}

test("controlled office: cuts each window only above its sill and the bench only near ground", async () => {
  const section = await fromIfc(office);
  expect(ids(section(30, 0.25))).toEqual([101, 102, 301]);
  expect(ids(section(30, 1.2))).toEqual([101, 102, 201]);
  const upper = section(40, 1.2);
  expect(upper.y).toBeCloseTo(5.2);
  expect(ids(upper)).toEqual([103, 104, 202]);
  expect(areas(upper, 202)[0]).toBeCloseTo(2.4 * 0.16);
  expect(ids(section(40, 2.6))).toEqual([103, 104]);
});

test("house: keeps the living room recess and cuts the wall but not the slab or low kitchen", async () => {
  const section = await fromIfc(house);
  const plan = section(45, 1.2);
  expect(areas(plan, 85)[0]).toBeCloseTo(4.95 * 3.8 - 0.45 * 0.7);
  expect(areas(plan, 135)[0]).toBeCloseTo(3.8 * 1.6);
  expect(areas(plan, 158)[0]).toBeCloseTo(1.8 * 0.2);
  expect(plan.shapes.some(({ id }) => id === 53 || id === 116)).toBe(false);
});

function placements(text: string) {
  return withIfc(new TextEncoder().encode(text), (_, api, handle) => storeyPlacements(api, handle));
}

test("uses world placement, not local elevation, converting project millimetres or feet", async () => {
  const shifted = house.replace("-14200.,-1300.", "-14200.,17800.");
  expect((await placements(shifted)).get(45)).toBeCloseTo(19.1);
  const imperial = office.replace(
    "#9=IFCUNITASSIGNMENT((#6,#7));",
    `
#801=IFCDIMENSIONALEXPONENTS(1,0,0,0,0,0,0);
#802=IFCMEASUREWITHUNIT(IFCLENGTHMEASURE(0.3048),#6);
#803=IFCCONVERSIONBASEDUNIT(#801,.LENGTHUNIT.,'FOOT',#802);
#9=IFCUNITASSIGNMENT((#803,#7));`,
  );
  expect((await placements(imperial)).get(40)).toBeCloseTo(4 * 0.3048);
});

test("a storey with no placement uses space bases, never unscaled elevations", async () => {
  const missing = office.replace("#43,$,$,.ELEMENT.,4.", "$,$,$,.ELEMENT.,4000.");
  const section = await fromIfc(missing);
  expect(section(40, 1.2).y).toBeCloseTo(5.2);
});
