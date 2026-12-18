import {
  IfcAPI,
  IFC4,
  IFCPRODUCT,
  IFCPROJECT,
  IFCRELAGGREGATES,
  IFCRELCONTAINEDINSPATIALSTRUCTURE,
  IFCRELNESTS,
} from "web-ifc";
import { getLine, readEvidence, referenceId } from "./evidence";

export interface IfcIdentity {
  readonly id: number;
  readonly ifcClass: string;
  readonly globalId: string | null;
  readonly name: string | null;
  readonly longName?: string;
}

export interface PropertyFact {
  readonly name: string;
  readonly set: string;
  readonly value: string;
  readonly source: "type" | "occurrence";
  readonly id: number;
  readonly unit?: string;
}

interface LinkedIdentity extends IfcIdentity {
  readonly relationshipId: number;
}

interface AreaUnit {
  readonly id: number;
  readonly source: "explicit" | "project";
  readonly label: string | undefined;
}

export interface NetFloorArea {
  readonly value: number;
  readonly squareMetres: number | null;
  readonly unit: AreaUnit | null;
  readonly quantityId: number;
  readonly setId: number;
  readonly relationshipId: number;
  readonly method: string | null;
}

export interface IfcModel {
  readonly objects: ReadonlyMap<number, IfcIdentity>;
  readonly storeys: ReadonlyMap<number, number>;
  readonly enclosing: ReadonlyMap<number, number>;
  readonly elevations: ReadonlyMap<number, number>;
  readonly properties: ReadonlyMap<number, readonly PropertyFact[]>;
  readonly materials: ReadonlyMap<number, readonly string[]>;
  readonly uses: ReadonlyMap<number, readonly string[]>;
  readonly spatial: ReadonlyMap<number, IfcIdentity>;
  readonly parents: ReadonlyMap<number, LinkedIdentity>;
  readonly contents: ReadonlyMap<number, readonly LinkedIdentity[]>;
  readonly netFloorAreas: ReadonlyMap<number, readonly NetFloorArea[]>;
}

export function spacesOnStorey(model: IfcModel, id: number) {
  const storey = model.spatial.get(id);
  if (storey?.ifcClass !== "IfcBuildingStorey") return { status: "absent-storey" } as const;

  const spaces = [];
  for (const space of model.spatial.values()) {
    if (space.ifcClass !== "IfcSpace") continue;
    const parent = model.parents.get(space.id);
    if (parent?.id !== id) continue;
    spaces.push({
      ...space,
      relationshipId: parent.relationshipId,
      contents: model.contents.get(space.id) ?? [],
      netFloorAreas: model.netFloorAreas.get(space.id) ?? null,
    });
  }
  return { status: "found", storey, building: model.parents.get(id) ?? null, spaces } as const;
}

export class IfcReadError extends Error {
  constructor(
    readonly code: "unreadable" | "unsupported-schema",
    options?: ErrorOptions,
  ) {
    super(
      code === "unsupported-schema"
        ? "Unsupported schema. Export the model as IFC4."
        : "Cannot read the IFC file. Check that the export is complete.",
      options,
    );
  }
}

// web-ifc can open a partial STEP stream. Check the envelope without decoding the model.
function checkEnvelope(bytes: Uint8Array) {
  const decoder = new TextDecoder();
  let end = bytes.length;
  while (end > 0 && [9, 10, 13, 32].includes(bytes[end - 1]!)) end--;
  const closing = "END-ISO-10303-21;";
  if (
    !decoder.decode(bytes.subarray(0, 32)).trimStart().startsWith("ISO-10303-21;") ||
    decoder.decode(bytes.subarray(end - closing.length, end)) !== closing
  ) {
    throw new IfcReadError("unreadable");
  }
}

// web-ifc cuts fewer openings than this one at a time, which is slow for rows of windows.
const settings = { BOOLEAN_UNION_THRESHOLD: 10 };

/** Return only file-scoped values. No native model or WASM references escape. */
export function readIfc(bytes: Uint8Array): Promise<IfcModel> {
  return withIfc(bytes, (snapshot) => snapshot);
}

export async function withIfc<T>(
  bytes: Uint8Array,
  extract: (snapshot: IfcModel, api: IfcAPI, model: number) => T,
  wasmUrl?: string,
): Promise<T> {
  checkEnvelope(bytes);
  const api = new IfcAPI();
  await api.Init(wasmUrl ? () => wasmUrl : undefined, true);
  try {
    const model = api.OpenModel(bytes, settings);
    if (model < 0) {
      // Unknown schemas are rejected before GetModelSchema can be called.
      const firstRecord = bytes.indexOf(35); // '#'
      const header = new TextDecoder().decode(bytes.subarray(0, firstRecord));
      const schema = /\bFILE_SCHEMA\s*\(\s*\(\s*'([^']+)'/i.exec(header)?.[1];
      throw new IfcReadError(schema && schema !== "IFC4" ? "unsupported-schema" : "unreadable");
    }
    if (api.GetModelSchema(model) !== "IFC4") throw new IfcReadError("unsupported-schema");
    const projects = api.GetLineIDsWithType(model, IFCPROJECT);
    if (projects.size() !== 1) throw new IfcReadError("unreadable");

    const identities = readIdentities(api, model);
    const snapshot: IfcModel = {
      ...identities,
      ...readLocations(api, model, identities.objects),
      ...readEvidence(api, model, identities.objects, projects.get(0)),
    };
    return extract(snapshot, api, model);
  } catch (cause) {
    if (cause instanceof IfcReadError) throw cause;
    throw new IfcReadError("unreadable", { cause });
  } finally {
    api.Dispose();
  }
}

// STEP names are uppercase. Use schema spellings, not minifiable JS constructor names.
const schemaNames = new Map(Object.keys(IFC4).map((name) => [name.toUpperCase(), name]));

function readIdentities(api: IfcAPI, model: number) {
  const objects = new Map<number, IfcIdentity>();
  const spatial = new Map<number, IfcIdentity>();
  const elevations = new Map<number, number>();
  for (const id of api.GetLineIDsWithType(model, IFCPRODUCT, true)) {
    const record: IFC4.IfcProduct = getLine(api, model, id);
    const type = api.GetNameFromTypeCode(record.type);
    const name = record.Name?.value ?? null;
    const longName = record instanceof IFC4.IfcSpace ? record.LongName?.value : null;
    const identity: IfcIdentity = {
      id,
      ifcClass: schemaNames.get(type) ?? type,
      globalId: record.GlobalId?.value ?? null,
      name,
      ...(longName && longName !== name ? { longName } : {}),
    };
    objects.set(id, identity);
    if (
      record instanceof IFC4.IfcBuilding ||
      record instanceof IFC4.IfcBuildingStorey ||
      record instanceof IFC4.IfcSpace
    ) {
      spatial.set(id, identity);
    }
    if (record instanceof IFC4.IfcBuildingStorey && record.Elevation) {
      const elevation: unknown = record.Elevation.value;
      if (typeof elevation === "number" && Number.isFinite(elevation))
        elevations.set(id, elevation);
    }
  }
  return { objects, spatial, elevations };
}

function readLocations(api: IfcAPI, model: number, objects: IfcModel["objects"]) {
  const parents = new Map<number, LinkedIdentity>();
  const contents = new Map<number, LinkedIdentity[]>();
  const enclosing = new Map<number, number>();
  for (const kind of [IFCRELAGGREGATES, IFCRELNESTS]) {
    for (const relationshipId of api.GetLineIDsWithType(model, kind)) {
      const relation: IFC4.IfcRelAggregates | IFC4.IfcRelNests = getLine(
        api,
        model,
        relationshipId,
      );
      const parentId = referenceId(relation.RelatingObject);
      const parent = objects.get(parentId);
      if (!parent && !api.GetLineType(model, parentId)) throw new IfcReadError("unreadable");
      for (const ref of relation.RelatedObjects) {
        const id = referenceId(ref);
        const child = objects.get(id);
        if (!child && !api.GetLineType(model, id)) throw new IfcReadError("unreadable");
        if (!parent || !child) continue;
        enclosing.set(id, parentId);
        if (kind !== IFCRELAGGREGATES) continue;
        const direct =
          (parent.ifcClass === "IfcBuilding" && child.ifcClass === "IfcBuildingStorey") ||
          (parent.ifcClass === "IfcBuildingStorey" && child.ifcClass === "IfcSpace");
        if (!direct) continue;
        const existing = parents.get(id);
        if (existing && existing.relationshipId !== relationshipId)
          throw new IfcReadError("unreadable");
        parents.set(id, { ...parent, relationshipId });
      }
    }
  }

  for (const relationshipId of api.GetLineIDsWithType(model, IFCRELCONTAINEDINSPATIALSTRUCTURE)) {
    const relation: IFC4.IfcRelContainedInSpatialStructure = getLine(api, model, relationshipId);
    const container = referenceId(relation.RelatingStructure);
    const parent = objects.get(container);
    if (!parent) throw new IfcReadError("unreadable");
    for (const ref of relation.RelatedElements) {
      const id = referenceId(ref);
      const object = objects.get(id);
      if (!object) throw new IfcReadError("unreadable");
      enclosing.set(id, container);
      if (parent.ifcClass === "IfcSpace") {
        const items = contents.get(container) ?? [];
        items.push({ ...object, relationshipId });
        contents.set(container, items);
      }
    }
  }
  return { parents, contents, enclosing, storeys: resolveStoreys(objects, enclosing) };
}

function resolveStoreys(objects: IfcModel["objects"], enclosing: Map<number, number>) {
  const storeys = new Map<number, number>();
  for (const { id, ifcClass } of objects.values()) {
    if (ifcClass === "IfcBuildingStorey") storeys.set(id, id);
  }
  // Consume each edge once, including paths that end outside a storey or form a cycle.
  const path: number[] = [];
  const visited = new Set<number>();
  for (let id of enclosing.keys()) {
    path.length = 0;
    while (!storeys.has(id) && enclosing.has(id) && !visited.has(id)) {
      path.push(id);
      visited.add(id);
      id = enclosing.get(id)!;
    }
    const storey = storeys.get(id);
    if (storey !== undefined) for (const child of path) storeys.set(child, storey);
  }
  return storeys;
}
