/// <reference types="vite-plus/client" />
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { IfcAPI, IFCSPACE, type FlatMesh } from "web-ifc";
import { expect, test } from "vite-plus/test";
import controlled from "../../fixtures/controlled/office.ifc?raw";
import key from "../../fixtures/office/expected.json";
import { completeDrawing, extractSurfaces, type Drawing, type Surfaces } from "./drawing";
import { withIfc } from "./reader";

const twoWallsSharingOneBody = `
#900=IFCRECTANGLEPROFILEDEF(.AREA.,$,#501,6.,0.2);
#901=IFCEXTRUDEDAREASOLID(#900,#2,#4,3.);
#902=IFCSHAPEREPRESENTATION(#5,'Body','SweptSolid',(#901));
#903=IFCPRODUCTDEFINITIONSHAPE($,$,(#902));
#904=IFCPRODUCTDEFINITIONSHAPE($,$,(#902));
#910=IFCWALL('0StrataOffice000000910',$,'Ground wall',$,$,#33,#903,$,$);
#911=IFCWALL('0StrataOffice000000911',$,'Upper wall',$,$,#43,#904,$,$);
#920=IFCCARTESIANPOINT((0.,0.,1.));
#921=IFCAXIS2PLACEMENT3D(#920,$,$);
#922=IFCRECTANGLEPROFILEDEF(.AREA.,$,#501,1.,1.);
#923=IFCEXTRUDEDAREASOLID(#922,#921,#4,1.);
#924=IFCSHAPEREPRESENTATION(#5,'Body','SweptSolid',(#923));
#925=IFCPRODUCTDEFINITIONSHAPE($,$,(#924));
#927=IFCCARTESIANPOINT((1.5,0.,1.));
#928=IFCAXIS2PLACEMENT3D(#927,$,$);
#929=IFCEXTRUDEDAREASOLID(#922,#928,#4,1.);
#932=IFCSHAPEREPRESENTATION(#5,'Body','SweptSolid',(#929));
#926=IFCPRODUCTDEFINITIONSHAPE($,$,(#932));
#930=IFCOPENINGELEMENT('0StrataOffice000000930',$,'Ground opening',$,$,#33,#925,$,.OPENING.);
#931=IFCOPENINGELEMENT('0StrataOffice000000931',$,'Upper opening',$,$,#43,#926,$,.OPENING.);
#940=IFCRELVOIDSELEMENT('0StrataOffice000000940',$,$,$,#910,#930);
#941=IFCRELVOIDSELEMENT('0StrataOffice000000941',$,$,$,#911,#931);
#942=IFCRELCONTAINEDINSPATIALSTRUCTURE('0StrataOffice000000942',$,$,$,(#910),#30);
#943=IFCRELCONTAINEDINSPATIALSTRUCTURE('0StrataOffice000000943',$,$,$,(#911),#40);
`;
const office = new TextEncoder().encode(
  controlled.replace(/ENDSEC;\s*END-ISO/, () => twoWallsSharingOneBody + "ENDSEC;\nEND-ISO"),
);

function listed({ parts, buffers }: Surfaces) {
  return parts
    .map(({ id, geometry, matrix }) => {
      const { vertices, indices } = buffers.get(geometry)!;
      const digest = createHash("sha256").update(vertices).update(indices).digest("hex");
      return [id, digest, ...matrix].join(" ");
    })
    .toSorted();
}

function edgesAlongLength({ parts, buffers }: Surfaces, id: number) {
  const along = new Set<number>();
  for (const part of parts) {
    if (part.id !== id) continue;
    const { vertices } = buffers.get(part.geometry)!;
    for (let i = 0; i < vertices.length; i += 6) along.add(Math.round(vertices[i]! * 100) / 100);
  }
  return [...along].toSorted((a, b) => a - b);
}

function draw(bytes: Uint8Array, budget: number) {
  return withIfc(bytes, (model, api, handle) => {
    const shared: Drawing[] = [];
    const rest = extractSurfaces(model, api, handle, (ready) => shared.push(ready), budget);
    return { model, shared, rest };
  });
}

function onePass(bytes: Uint8Array) {
  return withIfc(bytes, (_, api, handle) => {
    const surfaces: Surfaces = { parts: [], buffers: new Map() };
    function collect({ expressID: id, geometries }: FlatMesh) {
      for (let i = 0; i < geometries.size(); i++) {
        const { geometryExpressID, flatTransformation: matrix } = geometries.get(i);
        const raw = api.GetGeometry(handle, geometryExpressID);
        const vertices = api.GetVertexArray(raw.GetVertexData(), raw.GetVertexDataSize());
        const indices = api.GetIndexArray(raw.GetIndexData(), raw.GetIndexDataSize());
        raw.delete();
        if (!indices.length) continue;
        const geometry = surfaces.parts.length;
        surfaces.buffers.set(geometry, { vertices, indices });
        surfaces.parts.push({ id, layer: "physical", geometry, matrix });
      }
    }
    api.StreamAllMeshes(handle, collect);
    api.StreamMeshes(handle, Array.from(api.GetLineIDsWithType(handle, IFCSPACE)), collect);
    return surfaces;
  });
}

test("a slow cut shares the rest of the building once, then returns only what was missing", async () => {
  const { model, shared, rest } = await draw(office, 0);
  expect(shared).toHaveLength(1);
  const [first] = shared as [Drawing];
  expect(first.model).toBe(model);
  expect(first.pending).toEqual([{ id: 911, layer: "physical" }]);
  const layers = Object.groupBy(first.parts, (part) => part.layer);
  expect(layers.space?.map((part) => part.id).toSorted()).toEqual([101, 102, 103, 104]);
  expect(layers.physical?.map((part) => part.id).toSorted()).toEqual([201, 202, 301, 910]);
  expect(rest.parts.map((part) => part.id)).toEqual([911]);
  for (const part of rest.parts) expect(rest.buffers.has(part.geometry)).toBe(true);

  const complete = completeDrawing(first, rest);
  expect(complete.pending).toEqual([]);
  expect(complete.model).toBe(model);
  expect(listed(complete)).toEqual(listed(await onePass(office)));
  expect(complete.parts.some((part) => part.id === 930 || part.id === 931)).toBe(false);
  expect(edgesAlongLength(complete, 910)).toEqual([-3, -0.5, 0.5, 3]);
  expect(edgesAlongLength(complete, 911)).toEqual([-3, 1, 2, 3]);
});

test("a quick cut returns the whole building in one pass", async () => {
  const { shared, rest } = await draw(office, Infinity);
  expect(shared).toEqual([]);
  expect(listed(rest)).toEqual(listed(await onePass(office)));
  expect(edgesAlongLength(rest, 911)).toEqual([-3, 1, 2, 3]);
  const plain = new TextEncoder().encode(controlled);
  const uncut = await draw(plain, 0);
  expect(uncut.shared).toEqual([]);
  expect(listed(uncut.rest)).toEqual(listed(await onePass(plain)));
});

function volumeAndArea({ parts, buffers }: Surfaces, id: number) {
  let volume = 0;
  let area = 0;
  for (const part of parts) {
    if (part.id !== id) continue;
    const { vertices: v, indices } = buffers.get(part.geometry)!;
    for (let t = 0; t < indices.length; t += 3) {
      const [a, b, c] = [indices[t]! * 6, indices[t + 1]! * 6, indices[t + 2]! * 6];
      const ux = v[b]! - v[a]!;
      const uy = v[b + 1]! - v[a + 1]!;
      const uz = v[b + 2]! - v[a + 2]!;
      const wx = v[c]! - v[a]!;
      const wy = v[c + 1]! - v[a + 1]!;
      const wz = v[c + 2]! - v[a + 2]!;
      const nx = uy * wz - uz * wy;
      const ny = uz * wx - ux * wz;
      const nz = ux * wy - uy * wx;
      area += Math.hypot(nx, ny, nz) / 2;
      volume += (v[a]! * nx + v[a + 1]! * ny + v[a + 2]! * nz) / 6;
    }
  }
  return { volume, area };
}

test.runIf(process.env.STRATA_OFFICE === "1")(
  "Nordic office: merging openings before cutting leaves a 33-window wall the same solid",
  async () => {
    const bytes = new Uint8Array(readFileSync(`fixtures/office/${key.file}`));
    const wall = 60880;
    const api = new IfcAPI();
    await api.Init(undefined, true);
    const cutOneByOne: Surfaces = { parts: [], buffers: new Map() };
    try {
      const handle = api.OpenModel(bytes);
      api.StreamMeshes(handle, [wall], (mesh) => {
        for (let i = 0; i < mesh.geometries.size(); i++) {
          const { geometryExpressID: geometry, flatTransformation: matrix } =
            mesh.geometries.get(i);
          const raw = api.GetGeometry(handle, geometry);
          cutOneByOne.buffers.set(geometry, {
            vertices: api.GetVertexArray(raw.GetVertexData(), raw.GetVertexDataSize()),
            indices: api.GetIndexArray(raw.GetIndexData(), raw.GetIndexDataSize()),
          });
          raw.delete();
          cutOneByOne.parts.push({ id: wall, layer: "physical", geometry, matrix });
        }
      });
    } finally {
      api.Dispose();
    }
    const { shared, rest } = await draw(bytes, 0);
    const complete = completeDrawing(shared[0]!, rest);
    expect(shared[0]!.pending.length).toBeGreaterThan(100);
    expect(listed(complete)).toEqual(listed(await onePass(bytes)));
    const merged = volumeAndArea(complete, wall);
    const expected = volumeAndArea(cutOneByOne, wall);
    expect(expected.volume).toBeGreaterThan(1);
    expect(merged.volume).toBeCloseTo(expected.volume, 6);
    expect(merged.area).toBeCloseTo(expected.area, 4);
  },
  60000,
);
