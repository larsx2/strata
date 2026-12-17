# 001 · Read the house

[Requirements M1 and M6](../PRD.md#required-behavior) · [Occurrence evidence](005-evidence.md)

## Purpose

Which spaces belong to this storey, and what is inside each one? Give manual controls and the assistant the same answer from IFC relationships, independently of geometry. See the [domain glossary](../GLOSSARY.md) for occurrence, aggregation, containment and quantity.

## Contract

1. **Open.** Accept local IFC4 STEP bytes, not a path or URL. Return a read-only snapshot of the buildings, storeys, spaces and directly contained objects needed for this question. Preserve source IDs, GlobalIds when present, IFC classes and nullable names. Release parser resources on success and failure. No network, graphics, database or AI.
2. **Locate.** Resolve buildings to storeys and storeys to spaces using direct `IfcRelAggregates` links. Resolve contents using `IfcRelContainedInSpatialStructure`. Keep the relationship IDs as evidence. Never assign by name, elevation or bounding box. Retain storeys and spaces without a direct parent. This direct-membership query excludes nested decomposition and secondary spatial references. An assembly part can belong to a storey through its parent without its own containment link.
3. **Query.** Given a snapshot and a storey STEP ID in that file, return distinct space occurrences and their direct contents. Compare by ID, not name or order. An absent storey is a different outcome from an existing storey with no recorded spaces. Neither proves anything about unmodeled physical rooms.
4. **Inspect.** For each space, retain any directly assigned `Qto_SpaceBaseQuantities.NetFloorArea` with the original value, quantity and set IDs, and explicit unit or project area unit reference. Preserve zero. Missing evidence is unknown, not zero. Keep conflicting candidates distinguishable. Do not substitute gross or slab areas.

## Failure boundaries

Distinguish unsupported schema from unreadable input. Check the declared schema and the STEP closing marker even if the parser accepts a partial file. Reject malformed or truncated input and broken references that prevent this query from being answered reliably; do not present parser failure as empty results. This is not a full IFC conformance validator. Do not retain parser handles in results or reuse STEP IDs across files.

## Independent checks

Use Vitest through Vite+ with the [unchanged house](../fixtures/models/Building-Architecture.ifc). Expectations come from inspecting the following records, never from the reader under test.

Read `#35`, `#45`, `#85` and `#135` after the parser is released. Verify IDs, classes, names and GlobalIds against the raw file. Cut the input immediately after `#86`: expect unreadable input, not a partial house. Reopen the complete file successfully.

| Question                    | Evidence and expected outcome                                                                                                                 |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Which building and storey?  | `#35` Single-family house → `#46` → `#45` 00 groundfloor.                                                                                     |
| Which spaces?               | `#86` links exactly `#85` living room and `#135` entry hall to `#45`.                                                                         |
| What's inside?              | `#119` places `#116` kitchen, an `IfcFurniture`, inside `#85`. No direct contents recorded for `#135`. Storey contents are not room contents. |
| What is the net floor area? | Both unknown. `#64` belongs to slab `#53` through `#65` and `#66`.                                                                            |

Use small in-memory IFC examples for missing versus empty storeys, duplicate names, a recorded zero area with its unit, broken links, malformed bytes and unsupported schema.
