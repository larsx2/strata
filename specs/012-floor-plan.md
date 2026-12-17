# 012 · Review a floor plan

[Requirements M2–M4](../PRD.md#required-behavior) · [Controlled office](../fixtures/controlled/KEY.md)

An architect can switch between 3D and a horizontal section of the same building. A plan shows intersections with placed geometry, not a drawing sheet, a projection of every object below the cut, or proof of room area.

- Start in 3D. In 2D, start on the selected occurrence’s storey when known, otherwise prefer a level with rooms at or above project zero. Cut 1.2 m above the level by default. Support another storey and cut height, including an empty section. Report absent geometry without discarding the model.
- Preserve STEP identity, selection, Find results, visibility, class colors, inspector and Ask. Floor navigation changes the plane, not the query. Show room names and recorded net areas where space permits. Never infer quantities from outlines.
- Pan, zoom, fit, pick and open object actions in the plan. Focus follows a known storey. Keep 3D presentation offsets out of section coordinates. Switching back frames the selection when possible. Reset returns to Exterior.
- Compute sections locally off the main thread. Cache recent cuts per file. Never display a stale plan after a change of model, storey or height. A plan failure leaves 3D usable.

Check the controlled office: the two Cedars have different IDs and areas (19 m² downstairs, 21 m² upstairs); Maple has no reported area. The coincident windows are distinct. A cut above both storeys must not show the last floor. Run `mise run check` and `bun run test:browser screens/plan.pw.ts screens/viewer.pw.ts`.
