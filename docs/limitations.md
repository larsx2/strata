# Limitations

## Files and geometry

Strata is a read-only desktop browser viewer for **one IFC4 STEP file** (`.ifc`) with one `IfcProject`. It does not open IFC2x3, IFC4.3, compressed archives or native Revit projects. It cannot edit or combine models. Use a WebGL 2 browser and a trusted export with drawable 3D geometry.

Opening a file is not an IFC conformance check. A successful load does not establish that every representation was drawn. An individual record without geometry is inspectable but cannot be framed. Mesh bounds are not source quantities. Large files can take substantial memory and time to reopen. Walls and slabs with many openings can appear a few seconds after the rest of the building. A worker keeps parsing off the UI thread, not out of the browser’s memory.

The importer stops rather than dropping properties if expanding shared property sets would exceed five million assignments. This is one guard against excessive allocation, not a general memory limit.

**2D** shows a horizontal cut through the loaded meshes, not an authored plan. Low furniture, overhead features and objects without meshes may not intersect it. Open contours are lines, not filled rooms. When a storey has no usable placement, Strata estimates its base from geometry, preferring room bottoms. That can put the cut at a different height than the author intended. A large section also needs memory for a worker copy of the geometry while in 2D.

## Room use and area

The **Rooms** category means `IfcSpace`, which can include circulation and other non-room areas. [Room interpretation](../src/model/evidence.ts) uses hard-coded conventions, not a general mapping of authoring systems:

- **Use:** Strata recognizes properties named `OccupancyType`, `RoomUse`, `SpaceUse` or `Use` (case-insensitive), plus `FI_Laajuustieto.Tyyppi`. Occurrence values take precedence over type defaults. Conflicting effective values leave use unresolved. A room name is not proof of use.
- **Meeting:** The filter treats `Meeting`, `Meeting room` and `Conference room` as equivalent. The [Nordic example](../specs/004-office.md) maps `0400-21-04` or `Kokoustila | KOKOUS` to Meeting only for an occurrence linked to `RAVA3Pro tilatyypit` classification `21-04` named `Kokoustila | KOKOUS`. Other project codes may need a different filter.
- **Area:** Only a directly assigned `Qto_SpaceBaseQuantities.NetFloorArea` counts. An explicit quantity unit overrides the project area unit. Strata compares unrounded values in m². It never substitutes gross area, slab quantities or mesh estimates. Choose one measurement method if conventions differ.

A room with no usable area can match “all meeting rooms” but remains **unassessed** for “meeting rooms over 20 m².” A recorded zero is known. [Storey rankings](../specs/010-storey-uncertainty.md) compare known subtotals, not estimates of the building’s actual area. Unassigned objects cannot make a storey win.

## Ask and privacy

Use Find for a local answer. **Ordinary Ask** sends one request to ChatGPT through the local Codex CLI. It can return prose and one operation, but cannot read that operation’s result before writing its answer. **Investigate** is a separate opt-in for one question: up to three local reads and four sequential requests. Values come from local evidence, but the assistant can still choose the wrong criteria. Compare the filters and STEP IDs with Find.

Review the [sharing details](../specs/007-provider.md) before sending. The IFC file and geometry buffers stay in the browser, but the question, recent text history, model summary and optional image can disclose project information. Only share data you have permission to send. Cancellation cannot retract a transmission or undo subscription usage. Keep private files outside the server root and keep raw evaluation results, screenshots and traces private. See [Security](../SECURITY.md).

## What the evaluations show

Offline tests exercise known files and scripted actions, not general language understanding. The [reported live Investigate runs](evaluations.md) used fixed questions on public fixtures. No live turn exercised more than one local read, and there was no held-out question set. Repeated passes on the same questions do not measure reliability on unfamiliar models, new wording or multi-read investigations.
