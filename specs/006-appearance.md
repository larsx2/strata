# 006 · Find an occurrence in 3D

[Viewer](002-model-viewer.md) · [Requirements M3–M5](../PRD.md#required-behavior)

An architect can distinguish one occurrence from other matches, including when several windows share geometry. The viewer uses the active file’s STEP record numbers. Presentation never changes placements, quantities, query scope or results.

- Pick the nearest visible space first in cutaway and physical geometry first in full view. Dragging does not pick. Hidden or isolated-out objects cannot be picked. Highlight matches together and distinguish the selection in cyan, including behind obstructions. Dim surrounding geometry or color by IFC class using the legend’s colors.
- Reveal a chosen row before focusing. Frame all its parts at their displayed positions. With no displayable geometry, leave the camera alone and allow inspection of the record.
- Draw white dimension lines just outside the selected object’s world bounds. Label width (X), height (Y) and length (Z) in metres. These are geometry extents, not authored dimensions. Track the projected edges during camera and display changes without changing the values. Omit end-on edges and clear the lines when the selection is removed or hidden.
- **Find → Isolate** limits the scene to matching objects. Right-click a class and choose **Isolate class** to start there. Follow subsequent classes, searches and filters without moving the camera. Preserve manually hidden objects. Selecting a match keeps isolation; **All objects**, empty or non-drawable results, **Exit isolation** and reset end it.
- Separate storeys vertically in increasing elevation order, leaving unassigned objects in place. Refit the building on separation or collapse. Require at least two distinct recorded elevations. Exploding individual components works even on a single storey. Reset restores appearance, visibility, placements and the original camera without deleting the results or conversation.

Verify by picking house spaces #85 and #135 and comparing with their tree records. On the controlled fixture, pick the repeated windows independently before and after separation. Hide one, check the count and reveal it from its row. Inspect the geometry-free record. Compare the original placements and area subtotal before and after reset. Exercise the same display operations on the multi-storey export.
