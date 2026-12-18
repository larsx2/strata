import { IFCBUILDINGSTOREY, IFCLOCALPLACEMENT, IFCPROJECT, type IFC4, type IfcAPI } from "web-ifc";
import { getLine, referenceId } from "./evidence";
import { readUnits } from "./evidence-units";

/** Placement matrices are Z-up in project units; streamed meshes are Y-up in metres. */
export function storeyPlacements(api: IfcAPI, handle: number): Map<number, number> {
  const placements = new Map<number, number>();
  const project: IFC4.IfcProject = getLine(
    api,
    handle,
    api.GetLineIDsWithType(handle, IFCPROJECT).get(0),
  );
  const scale = readUnits(project, (ref) => getLine(api, handle, referenceId(ref))).lengthScale();
  if (!scale) return placements;

  for (const id of api.GetLineIDsWithType(handle, IFCBUILDINGSTOREY)) {
    const storey: IFC4.IfcBuildingStorey = getLine(api, handle, id);
    if (!storey.ObjectPlacement) continue;
    const ref = referenceId(storey.ObjectPlacement);
    if (api.GetLineType(handle, ref) !== IFCLOCALPLACEMENT) continue;
    const y = api.GetWorldTransformMatrix(handle, ref)[14]! * scale;
    if (Number.isFinite(y)) placements.set(id, y);
  }
  return placements;
}
