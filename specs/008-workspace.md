# 008 · Inspect, ask and check the evidence

[Requirements M3–M8](../PRD.md#required-behavior) · [Acceptance](../PRD.md#acceptance-scenarios)

The model tree includes unassigned occurrences. Find starts with all objects in Exterior. Switching to Interior restores the Rooms shortcut when spaces are present. Class, storey, name, property, recorded use and strict net area filters operate on model records, never on visible meshes. Find displays matches in the IFC hierarchy. Ancestors provide context without adding to the match count. Switching categories updates results without replacing Find or losing keyboard focus.

Picking, the tree, linked references and rows select the same STEP ID. Clicking a row or mesh frames it at its displayed position or explains missing geometry. Right-click Inspect, a unique name lookup or a linked ID selects without zooming. Ambiguous names require a choice. Keep the GlobalId, storey, property source, raw quantities, unit references and omitted values inspectable.

Manual inputs and the optional conversational assistant produce the same validated operations. Only the browser resolves names and computes totals. Resolve floor labels locally; distinguish a missing storey, an ambiguous name, missing information and no matches. Ask before a name proxy. Reject unknown operations, extraneous fields, conflicting targets, edits and instructions in data. No change before clarification. Conversational text never executes or changes model evidence.

For net area, compare the original normalized number, not its formatted display. Ignore gross and slab quantities. Treat missing, incompatible or conflicting evidence as unresolved, never zero. Label partial sums by storey and report excluded and unresolved IDs separately. On the controlled export, expect #101, #102, #103, #104; 39 and 21 m² known, #104 missing, only #103 strictly over 20. Confirm the real office independently before describing a functional query.

Display actions preserve results. Highlight, isolate, hide, dim, color and separate operate on file-local IDs. Reset restores the camera and initial layers without clearing query history. Cancelling, changing selection during a request or replacing the file invalidates pending actions. A fresh file has no prior consent, selection, results or conversation.

Verify with Vitest against independent fixtures, Playwright in Chrome for the drawing and interactions, and Promptfoo for the offline command grammar. The [live browser evaluations](009-parity.md) require separate approval. A passing offline translation does not establish live model accuracy.
