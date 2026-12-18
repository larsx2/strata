import { IFCBUILDINGELEMENTPROXY, IFCRELVOIDSELEMENT, type FlatMesh, type IfcAPI } from "web-ifc";
import type { IFC4 } from "web-ifc";
import { getLine, referenceId } from "./evidence";
import type { IfcModel } from "./reader";
import { roofAssemblyIds } from "./roof";

interface Part {
  id: number;
  geometry: number;
  matrix: number[];
  layer: "space" | "roof" | "physical" | "proxy";
}

interface TriangleData {
  vertices: Float32Array;
  indices: Uint32Array;
}

export interface Surfaces {
  parts: Part[];
  buffers: Map<number, TriangleData>;
}

export interface Drawing extends Surfaces {
  model: IfcModel;
  storeyPlacements?: ReadonlyMap<number, number>;
  pending: Pick<Part, "id" | "layer">[];
}

const undrawn = new Set(["IfcOpeningElement", "IfcOpeningStandardCase", "IfcSpatialZone"]);

export function extractSurfaces(
  model: IfcModel,
  api: IfcAPI,
  handle: number,
  share: (ready: Drawing) => void,
  budget = 300,
): Surfaces {
  const roofs = roofAssemblyIds(api, handle);
  const known = new Set<number>();
  let spare = 0;
  let parts: Part[] = [];
  let buffers: Surfaces["buffers"] = new Map();

  function layerOf(id: number): Part["layer"] {
    if (model.objects.get(id)?.ifcClass === "IfcSpace") return "space";
    if (roofs.has(id)) return "roof";
    return api.GetLineType(handle, id) === IFCBUILDINGELEMENTPROXY ? "proxy" : "physical";
  }
  function collect(mesh: FlatMesh, cut: boolean) {
    const id = mesh.expressID;
    const layer = layerOf(id);
    for (let i = 0; i < mesh.geometries.size(); i++) {
      const placement = mesh.geometries.get(i);
      if (placement.geomType !== 0) continue;
      const source = placement.geometryExpressID;
      // web-ifc reports one ID for a body shared by several cut hosts, though their holes differ.
      const geometry = cut && known.has(source) ? --spare : source;
      if (!known.has(geometry)) {
        const raw = api.GetGeometry(handle, source);
        try {
          if (!raw.GetIndexDataSize()) continue;
          buffers.set(geometry, {
            vertices: api.GetVertexArray(raw.GetVertexData(), raw.GetVertexDataSize()),
            indices: api.GetIndexArray(raw.GetIndexData(), raw.GetIndexDataSize()),
          });
          known.add(geometry);
        } finally {
          raw.delete();
        }
      }
      parts.push({ id, layer, geometry, matrix: placement.flatTransformation });
    }
  }

  const openings = new Map<number, number>();
  for (const id of api.GetLineIDsWithType(handle, IFCRELVOIDSELEMENT)) {
    const relation: IFC4.IfcRelVoidsElement = getLine(api, handle, id);
    const host = referenceId(relation.RelatingBuildingElement);
    if (model.objects.has(host)) openings.set(host, (openings.get(host) ?? 0) + 1);
  }
  const whole: number[] = [];
  const rooms: number[] = [];
  for (const { id, ifcClass } of model.objects.values()) {
    if (openings.has(id) || undrawn.has(ifcClass)) continue;
    (ifcClass === "IfcSpace" ? rooms : whole).push(id);
  }
  api.StreamMeshes(handle, whole, (mesh) => collect(mesh, false));
  api.StreamMeshes(handle, rooms, (mesh) => collect(mesh, false));

  const cuts = [...openings].toSorted(([, a], [, b]) => a - b).map(([id]) => id);
  const waiting = new Set(cuts);
  let remaining = 0;
  for (const count of openings.values()) remaining += count;
  let cut = 0;
  let start: number | undefined = performance.now();
  api.StreamMeshes(handle, cuts, (mesh) => {
    collect(mesh, true);
    waiting.delete(mesh.expressID);
    const count = openings.get(mesh.expressID) ?? 0;
    cut += count;
    remaining -= count;
    if (start === undefined || !waiting.size) return;
    const elapsed = performance.now() - start;
    const stillToCome = (elapsed * remaining) / cut;
    if (elapsed < budget || stillToCome < 2 * budget) return;
    start = undefined;
    const pending = Array.from(waiting, (id) => ({ id, layer: layerOf(id) }));
    share({ model, parts, buffers, pending });
    parts = [];
    buffers = new Map();
  });
  return { parts, buffers };
}

export function completeDrawing(first: Drawing, rest: Surfaces): Drawing {
  return {
    ...first,
    parts: [...first.parts, ...rest.parts],
    buffers: new Map([...first.buffers, ...rest.buffers]),
    pending: [],
  };
}
