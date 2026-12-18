import { IFCRELAGGREGATES, IFCROOF, type IfcAPI, type IFC4 } from "web-ifc";
import { getLine, referenceId } from "./evidence";

export function roofAssemblyIds(api: IfcAPI, handle: number) {
  const roofs = new Set(api.GetLineIDsWithType(handle, IFCROOF));
  if (!roofs.size) return roofs;

  const children = new Map<number, number[]>();
  for (const id of api.GetLineIDsWithType(handle, IFCRELAGGREGATES)) {
    const relation: IFC4.IfcRelAggregates = getLine(api, handle, id);
    const parent = referenceId(relation.RelatingObject);
    const parts = children.get(parent) ?? [];
    for (const child of relation.RelatedObjects) parts.push(referenceId(child));
    children.set(parent, parts);
  }
  // Set iteration visits newly added descendants once, even in cyclic exports.
  for (const id of roofs) {
    const parts = children.get(id);
    if (!parts) continue;
    for (const part of parts) roofs.add(part);
  }
  return roofs;
}
