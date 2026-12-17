# 005 · Inspect an occurrence and its evidence

[Requirements M3, M5 and M6](../PRD.md#required-behavior) · [Glossary](../GLOSSARY.md)

Extend the [house reader](001-ifc-reader.md) so an architect can verify why an object matched, even when it cannot be drawn. Keep its direct spatial query and local, file-scoped lifetime unchanged. Selection, filtering and totals consume this evidence; they do not change it.

- **Identity and location.** Include every `IfcProduct` occurrence, not its type, keyed by STEP ID. Trace containment and decomposition to the enclosing storey, including each storey itself. Keep recorded elevations in project units for ordering. Leave missing assignments and elevations unknown; never infer them from geometry or names.
- **Properties and use.** Preserve property set, name, value, unit when known, source record and occurrence or type origin. Keep both sources inspectable. Use the [recognized room-use fields](../docs/limitations.md#room-use-and-area), preferring occurrence evidence over type defaults. Retain distinct competing values at the effective priority. A name, long name or description alone never establishes use. Keep the raw Nordic occupancy code and Finnish type property available for inspection.
- **Net floor area.** Retain each direct `Qto_SpaceBaseQuantities.NetFloorArea` and its provenance. Convert its explicit area unit, otherwise the project area unit, to m² without rounding. Preserve zero, unknown units and competing measurements separately. Never substitute gross or slab areas. Reject broken evidence links instead of silently dropping results. Unsupported conversions leave the normalized value unknown.

## Independent checks

Run `mise exec -- bun run test src/model/reader.test.ts src/model/evidence.test.ts`. In the house, furniture `#116` belongs to storey `#45` via space `#85`; slab `#53` has occurrence fire rating `#56` and type rating `#50`. Exercise conflicting use, missing units and fractional thresholds with in-memory IFC records.

- [Controlled model](../fixtures/controlled/KEY.md): check windows `#201` and `#202`, unassigned `#301`, non-drawable `#302`, and meeting spaces `#101`–`#104`: 19, 20, 21 m² and unknown. Only `#103` exceeds 20 m²; known areas total 60 m².
- [Nordic office](../fixtures/office/expected.json): compare the 29 classified meeting spaces, nine matches above 20 m² and 63 spaces without use evidence by STEP ID. Trace the classification via `#66483` → `#164290` → `#245595`.
