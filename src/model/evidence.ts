import {
  IFC4,
  IFCRELASSOCIATESCLASSIFICATION,
  IFCRELASSOCIATESMATERIAL,
  IFCRELDEFINESBYPROPERTIES,
  IFCRELDEFINESBYTYPE,
  type Handle,
  type IfcAPI,
  type IfcLineObject,
} from "web-ifc";
import { readUnits } from "./evidence-units";
import type { IfcModel, NetFloorArea, PropertyFact } from "./reader";

// oxlint-disable-next-line typescript/no-unnecessary-type-parameters
export function getLine<T = IfcLineObject | undefined>(api: IfcAPI, model: number, id: number): T {
  // web-ifc types every record as any; callers state the record type or narrow it with instanceof.
  // oxlint-disable-next-line typescript/no-unsafe-return
  return api.GetLine(model, id);
}

export function referenceId(ref: Handle<unknown> | IfcLineObject): number {
  return "value" in ref ? ref.value : ref.expressID;
}

// web-ifc returns a single handle or a handle whose value contains multiple STEP IDs.
function definitionIds(definition: IFC4.IfcPropertySetDefinitionSelect): number[] {
  const ids = "value" in definition ? definition.value : definition.expressID;
  if (!Array.isArray(ids)) return [ids];
  return ids.map((item) => (typeof item === "number" ? item : referenceId(item)));
}

// A bare occupancy code is not a universal vocabulary. Verify the classification in this file.
function classifiedMeetings(api: IfcAPI, model: number) {
  const meetings = new Set<number>();
  for (const id of api.GetLineIDsWithType(model, IFCRELASSOCIATESCLASSIFICATION)) {
    const relation: IFC4.IfcRelAssociatesClassification = getLine(api, model, id);
    const entry = getLine(api, model, referenceId(relation.RelatingClassification));
    if (
      !(entry instanceof IFC4.IfcClassificationReference) ||
      entry.Identification?.value !== "21-04" ||
      entry.Name?.value !== "Kokoustila | KOKOUS" ||
      !entry.ReferencedSource
    )
      continue;
    const source = getLine(api, model, referenceId(entry.ReferencedSource));
    if (!(source instanceof IFC4.IfcClassification) || source.Name.value !== "RAVA3Pro tilatyypit")
      continue;
    for (const ref of relation.RelatedObjects) meetings.add(referenceId(ref));
  }
  return meetings;
}

function recordedUses(facts: readonly PropertyFact[], classified: boolean) {
  const occurrence = new Map<string, string>();
  const type = new Map<string, string>();
  for (const fact of facts) {
    const finnishType = fact.set === "FI_Laajuustieto" && fact.name === "Tyyppi";
    if (!finnishType && !/^(OccupancyType|RoomUse|SpaceUse|Use)$/i.test(fact.name)) continue;
    let value = fact.value.trim();
    if (!value) continue;
    if (classified && (value === "0400-21-04" || value === "Kokoustila | KOKOUS"))
      value = "Meeting";
    const target = fact.source === "occurrence" ? occurrence : type;
    target.set(value.toLowerCase(), value);
  }
  return [...(occurrence.size ? occurrence : type).values()];
}

export function readEvidence(
  api: IfcAPI,
  model: number,
  objects: IfcModel["objects"],
  projectId: number,
) {
  const properties = new Map<number, PropertyFact[]>();
  const netFloorAreas = new Map<number, NetFloorArea[]>();
  const uses = new Map<number, string[]>();

  function lookup(ref: Handle<unknown> | IfcLineObject): IfcLineObject {
    const record = getLine(api, model, referenceId(ref));
    if (!record) throw new Error("Missing evidence record");
    return record;
  }
  const units = readUnits(getLine(api, model, projectId), lookup);

  // A small STEP file can assign every list value to thousands of products.
  let remainingAssignments = 5_000_000;

  function readProperties(
    set: IFC4.IfcPropertySet,
    source: PropertyFact["source"],
    targets: number,
  ) {
    const facts: PropertyFact[] = [];
    for (const ref of set.HasProperties) {
      const property = lookup(ref);
      let values: readonly IFC4.IfcValue[];
      let explicit: IFC4.IfcUnit | null = null;
      if (property instanceof IFC4.IfcPropertySingleValue && property.NominalValue) {
        values = [property.NominalValue];
        explicit = property.Unit;
      } else if (property instanceof IFC4.IfcPropertyListValue && property.ListValues) {
        values = property.ListValues;
        explicit = property.Unit;
      } else if (
        property instanceof IFC4.IfcPropertyEnumeratedValue &&
        property.EnumerationValues
      ) {
        values = property.EnumerationValues;
        if (property.EnumerationReference) {
          const enumeration = lookup(property.EnumerationReference);
          if (enumeration instanceof IFC4.IfcPropertyEnumeration) explicit = enumeration.Unit;
        }
      } else continue;
      for (const measure of values) {
        if (measure.value == null) continue;
        remainingAssignments -= targets;
        if (remainingAssignments < 0) throw new Error("Too many property assignments");
        const unit = units.label(measure, explicit);
        if (!targets) continue;
        facts.push({
          id: property.expressID,
          source,
          set: set.Name?.value ?? "",
          name: property.Name.value,
          value: String(measure.value),
          ...(unit ? { unit } : {}),
        });
      }
    }
    return facts;
  }

  type Related = readonly (Handle<unknown> | IfcLineObject)[];

  function definition(setId: number) {
    const set = getLine(api, model, setId);
    if (!set) throw new Error("Missing property definition");
    return set;
  }

  function attachProperties(
    set: IFC4.IfcPropertySet,
    related: Related,
    source: PropertyFact["source"],
  ) {
    let targets = 0;
    for (const ref of related) {
      if (objects.has(referenceId(ref))) targets++;
    }
    const facts = readProperties(set, source, targets);
    if (!facts.length) return;
    for (const ref of related) {
      const id = referenceId(ref);
      if (!objects.has(id)) continue;
      const current = properties.get(id) ?? [];
      current.push(...facts);
      properties.set(id, current);
    }
  }

  // Net floor area is read from occurrence quantities only.
  function attachAreas(set: IFC4.IfcElementQuantity, related: Related, relationshipId: number) {
    for (const ref of related) {
      const id = referenceId(ref);
      if (!objects.has(id) && !api.GetLineType(model, id))
        throw new Error("Missing quantity target");
    }
    for (const ref of set.Quantities) {
      const quantity = lookup(ref);
      if (!(quantity instanceof IFC4.IfcQuantityArea) || quantity.Name.value !== "NetFloorArea")
        continue;
      const area: NetFloorArea = {
        ...units.area(quantity),
        quantityId: quantity.expressID,
        setId: set.expressID,
        relationshipId,
        method: set.MethodOfMeasurement?.value ?? null,
      };
      for (const object of related) {
        const id = referenceId(object);
        if (objects.get(id)?.ifcClass !== "IfcSpace") continue;
        const current = netFloorAreas.get(id) ?? [];
        current.push(area);
        netFloorAreas.set(id, current);
      }
    }
  }

  for (const id of api.GetLineIDsWithType(model, IFCRELDEFINESBYPROPERTIES)) {
    const relation: IFC4.IfcRelDefinesByProperties = getLine(api, model, id);
    for (const setId of definitionIds(relation.RelatingPropertyDefinition)) {
      const set = definition(setId);
      if (set instanceof IFC4.IfcPropertySet)
        attachProperties(set, relation.RelatedObjects, "occurrence");
      else if (
        set instanceof IFC4.IfcElementQuantity &&
        set.Name?.value === "Qto_SpaceBaseQuantities"
      )
        attachAreas(set, relation.RelatedObjects, id);
    }
  }
  for (const id of api.GetLineIDsWithType(model, IFCRELDEFINESBYTYPE)) {
    const relation: IFC4.IfcRelDefinesByType = getLine(api, model, id);
    const type = lookup(relation.RelatingType);
    if (!(type instanceof IFC4.IfcTypeObject) || !type.HasPropertySets) continue;
    for (const ref of type.HasPropertySets) {
      const set = definition(referenceId(ref));
      if (set instanceof IFC4.IfcPropertySet)
        attachProperties(set, relation.RelatedObjects, "type");
    }
  }

  // Direct occurrence associations only. A layer set is not a single material.
  const materials = new Map<number, string[]>();
  for (const id of api.GetLineIDsWithType(model, IFCRELASSOCIATESMATERIAL)) {
    const relation: IFC4.IfcRelAssociatesMaterial = getLine(api, model, id);
    const material = getLine(api, model, referenceId(relation.RelatingMaterial));
    if (!(material instanceof IFC4.IfcMaterial) || !material.Name?.value) continue;
    for (const ref of relation.RelatedObjects) {
      const object = referenceId(ref);
      if (!objects.has(object)) continue;
      const names = materials.get(object) ?? [];
      if (!names.includes(material.Name.value)) names.push(material.Name.value);
      materials.set(object, names);
    }
  }

  const meetings = classifiedMeetings(api, model);
  for (const [id, facts] of properties) {
    if (objects.get(id)?.ifcClass !== "IfcSpace") continue;
    const values = recordedUses(facts, meetings.has(id));
    if (values.length) uses.set(id, values);
  }
  return { properties, netFloorAreas, uses, materials };
}
