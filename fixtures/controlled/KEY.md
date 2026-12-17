# Controlled office · design key

[office.ifc](office.ifc) is original synthetic IFC4 STEP data authored directly for Strata by Strata contributors with AI assistance. No source export, client data or third-party geometry was used or modified. The fixture and this key are dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). From this directory run `shasum -a 256 -c office.ifc.sha256` before use.

These expectations come from the room schedule, not parser output. Project `#10` contains building `#20`. Ground floor `#30` is at 0 m and Upper floor `#40` at 4 m. Each space has `Pset_SpaceCommon.OccupancyType = Meeting` through `#402`. Read `Qto_SpaceBaseQuantities.NetFloorArea` using project unit `#7` unless overridden.

| IfcSpace | Name  | Storey | Source quantity     | Net m²  | Above 20 m² |
| -------- | ----- | ------ | ------------------- | ------- | ----------- |
| `#101`   | Cedar | `#30`  | `#411` 19 m²        | 19      | No          |
| `#102`   | Birch | `#30`  | `#421` 20 m²        | 20      | No          |
| `#103`   | Cedar | `#40`  | `#431` 21000000 mm² | 21      | Yes         |
| `#104`   | Maple | `#40`  | Absent              | Unknown | Unknown     |

Unit `#8` overrides the project on `#431`: divide by 1000². Ground totals 39 m², upper 21 m² known with one omission, combined 60 m² known with one omission. The strict filter returns only upper Cedar, with Maple undecidable. Both Cedars require clarification when targeted by name alone. The four drawable volumes are 4 m deep and 3 m high; Maple’s shape is not evidence of a reported area.

- `IfcWindow` `#201` and `#202` share solid `#551` at the same plan position, one per storey, lower edges at 1 and 5 m respectively. Selecting or hiding one must not affect the other.
- `IfcFurniture` `#301` (Bench) has geometry but no spatial containment. Do not assign it by elevation.
- `IfcFurniture` `#302` (Desk) belongs to `#30` but has no representation. Inspect by identity without framing.
