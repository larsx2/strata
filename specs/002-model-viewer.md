# 002 · Open and navigate a model

[Requirements M1–M3](../PRD.md#required-behavior) · [Model evidence](001-ifc-reader.md)

An architect opens a local IFC4 export and can identify a room without an account, upload or AI call. Open and reset every model in Exterior, with the physical building visible. Place Exterior on the left and Interior on the right. Interior shows space volumes, removes roof assemblies and suppresses gross spatial envelopes. Frame the building rather than remote coordination markers. Presentation never changes source evidence.

## Model session

- One active file. Read in a disposable worker; return identity records, placements and owned triangle buffers, never parser handles. Share geometry within one file, not occurrences. Keep file contents and the WASM binary local.
- Cutting openings out of walls and slabs can take longer than everything else in a file. When it does, show the rest of the building first and report how many elements are still being drawn. Those elements can already be found and inspected, and are never reported as having no geometry. When they arrive, add them to the same view: keep the selection, the appearance and a camera the user has moved. A capture waits for the complete building. A failure while cutting is a failed load.
- Replacing a file immediately retires the previous worker, controls, geometry, materials and selection. A stale load cannot replace a newer one. Reject damaged or unsupported input and files with no drawable geometry. Provide a route back to the sample. Explain missing WebGL 2 without presenting an empty scene as a valid model.
- Fit, orbit, pan and zoom with pointer and keyboard. Resize without stretching. Render on demand. Dragging must not select. Pick either house space by mesh or name; show source ID, GlobalId, class and reported area. A selection does not depend on the camera.

## Performance targets set before measurement

Reference: Apple Silicon Mac, desktop Chrome, 1440 × 900 CSS pixels at 1×, bundled house, local production server. Target navigation to first successful room pick under 3 s, repeat local open to ready under 1.5 s, peak combined live JS heap under 128 MiB (page and dedicated worker). Track process memory separately: JS heap excludes WASM, native buffers and GPU allocations. These are investigation thresholds, not CI timeouts or promises for other files.

## Evidence and boundaries

Playwright drives the production page: change the camera, refit, select both rooms, restore the roof, replace the file, recover from invalid input and try without WebGL 2. Validate the exported identities against the reader, not screen coordinates alone. House #85 and #135 have unknown area.

[Drawing checks](../src/model/drawing.test.ts) compare the two-step drawing with one pass over the same file, surface by surface, and place each wall's opening from the fixture's own coordinates. With the Nordic office they also compare a 33-window wall cut with merged openings against the same wall cut one opening at a time. A [browser scenario](../screens/viewer.pw.ts) opens generated window walls, inspects and captures one before it is drawn, and waits for it to appear selected in the same canvas.

Use the [controlled office](003-controlled.md) to distinguish repeated windows and inspect an object without geometry. Check the [tree, filters and rows](008-workspace.md) against the same IDs. No generated walls, inferred measurements or model editing.
