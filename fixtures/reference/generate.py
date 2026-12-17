# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["ifcopenshell==0.8.4"]
# ///
"""Read pinned local IFC4 STEP files without loading geometry or Strata."""

import hashlib
import json
from pathlib import Path

import ifcopenshell
from ifcopenshell.util.element import get_aggregate, get_container

FIXTURES = Path(__file__).resolve().parents[1]
BENCH = {
    "west_riverside_hospital/arc_ifc4": "IfcDoor",
    "west_riverside_hospital/mech_ifc4": "IfcDuctSegment",
    "west_riverside_hospital/plumb_ifc4": "IfcPipeSegment",
    "west_riverside_hospital/sprinkle_ifc4": "IfcPipeSegment",
    "west_riverside_hospital/str_ifc4": "IfcBeam",
    "digital_hub/heating": "IfcPipeSegment",
    "digital_hub/plumbing": "IfcPipeSegment",
    "digital_hub/ventilation": "IfcDuctSegment",
    "fantasy_hotel_1/arc": "IfcBeam",
    "fantasy_office_building_2/arc": "IfcWall",
    "fantasy_residential_building_1/arc": "IfcDoor",
}
DEEP = {
    "west_riverside_hospital/arc_ifc4",
    "digital_hub/ventilation",
    "fantasy_office_building_2/arc",
}


def cases():
    yield ("models/Building-Architecture.ifc",
           "8790a1e193e82b8e7e7f337ec2633cd40f2120590317a1443503a25b079e2e80",
           ["IfcSpace", "IfcFurniture"], True)
    controlled = (FIXTURES / "controlled/office.ifc.sha256").read_text().split()[0]
    yield "controlled/office.ifc", controlled, ["IfcSpace", "IfcWindow"], True
    office = json.loads((FIXTURES / "office/expected.json").read_text())
    yield f'office/{office["file"]}', office["sha256"], ["IfcSpace"], True
    for line in (FIXTURES / "ifc-bench/files.tsv").read_text().splitlines():
        file, _, digest = line.split("\t")
        if file.endswith(".ifc"):
            name = file.removesuffix(".ifc")
            yield f"ifc-bench/models/{file}", digest, [BENCH[name]], name in DEEP


def spatial(model, classes):
    parents = []
    for rel in model.by_type("IfcRelAggregates"):
        parent = rel.RelatingObject
        for child in rel.RelatedObjects:
            if (parent.is_a("IfcBuilding") and child.is_a("IfcBuildingStorey")) or (
                parent.is_a("IfcBuildingStorey") and child.is_a("IfcSpace")
            ):
                parents.append((child.id(), rel.id(), parent.id()))
    contents = [
        (item.id(), rel.id(), rel.RelatingStructure.id())
        for rel in model.by_type("IfcRelContainedInSpatialStructure")
        if rel.RelatingStructure.is_a("IfcSpace")
        for item in rel.RelatedElements
    ]
    storeys = []
    for ids in classes.values():
        for step_id in ids:
            item = model.by_id(step_id)
            level = (get_aggregate(item) if item.is_a("IfcSpace")
                     else get_container(item, ifc_class="IfcBuildingStorey"))
            storeys.append((step_id, level.id() if level else None))
    return {"parents": sorted(parents), "contents": sorted(contents), "storeys": sorted(storeys)}


def reference(file, digest, types, deep):
    path = FIXTURES / file
    with path.open("rb") as source:
        if hashlib.file_digest(source, "sha256").hexdigest() != digest:
            raise ValueError(f"{file}: SHA-256 mismatch")
    model = ifcopenshell.open(path)
    if model.schema != "IFC4":
        raise ValueError(f"{file}: unexpected schema {model.schema}")
    classes = {
        kind: sorted(item.id() for item in model.by_type(kind, include_subtypes=False))
        for kind in types
    }
    if not all(classes.values()):
        raise ValueError(f"{file}: expected occurrences of {types}")
    result = {"sha256": digest, "classes": classes}
    if deep:
        result["spatial"] = spatial(model, classes)
    return result


if __name__ == "__main__":
    manifest = {file: reference(file, *args) for file, *args in cases()}
    output = Path(__file__).parent / ".local/manifest.json"
    output.parent.mkdir(exist_ok=True)
    output.write_text(json.dumps(manifest, separators=(",", ":")) + "\n")
    print(f"IfcOpenShell {ifcopenshell.version}: {len(manifest)} models → {output}")
