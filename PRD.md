# Strata — product requirements

Strata is an open-source, read-only desktop browser application for exploring one local IFC4 building model at a time. This document defines the intended behavior. See [limitations](docs/limitations.md) for supported conventions and [evaluations](docs/evaluations.md) for what has been verified.

## User and goal

An architect reviewing an IFC export needs to answer questions about the building and locate the evidence in 3D without opening the authoring application. Opening, inspecting and querying a model must work without an account or AI provider. The optional assistant interprets plain-English requests. The same criteria must produce the same objects and quantities through either path.

## Workspace

- **Left sidebar:** Switch between Find and Ask without losing results or conversation. Provide a searchable IFC relationship tree, including unassigned objects. Let the user collapse the sidebar.
- **3D viewer:** Keep the building visible during inspection. Distinguish selection from highlighted matches. Provide camera and visibility controls, a labeled reset, a command palette and a keyboard reference. Respect reduced motion.
- **[2D floor plan](specs/012-floor-plan.md):** Inspect a horizontal cut by storey and height using the same selection, queries and visibility as 3D.
- **Element inspector:** Show the occurrence, geometry, relationships, recorded properties and identifiers without replacing Ask. On narrow screens, share the panel space with navigation. Distinguish mesh bounds from source measurements.

## Required behavior

- **M1 · Open a model.** Show loading, ready and actionable failure states. Never present a failed import as an empty building. Replacing the file clears previous selections, results, drafts and threads. Late responses cannot affect the new model.
- **M2 · Navigate.** Fit the building on load. Support orbit, pan, zoom and focus. Explain the WebGL 2 requirement when unavailable. See [model session](specs/002-model-viewer.md).
- **M3 · Inspect.** A pick, tree item and result row must identify the same occurrence. Show IFC class, identifier, name, storey and [available evidence](specs/005-evidence.md) with units. A record without displayable geometry remains inspectable. Explain why it cannot be framed.
- **M4 · Control visibility.** Hide, isolate or highlight objects. Dim surroundings or color by IFC class with a legend. Reset restores appearance, visibility, placements and camera framing. Clear visual selection without deleting results or conversation.
- **M5 · Separate the model.** Separate storeys vertically in elevation order when at least two distinct elevations are available. Explain when unavailable. Allow individual components to spread apart even on one storey. Both [display changes](specs/006-appearance.md) must be reversible and preserve picking and source measurements.
- **M6 · Query.** Filter by IFC class, storey, name, recorded use, property and net room area. Support lists, counts, selected-object property lookup and [area comparisons by storey](specs/010-storey-uncertainty.md), including ties and omissions.
- **M7 · Review answers.** Show criteria, counts and linked rows with names, storeys and relevant values. Selecting a row reveals and frames the object when possible. Inspect leaves the camera still. Keep [results](specs/008-workspace.md) independent of visibility.
- **M8 · Ask and direct the viewer.** Ordinary Ask supports conversation and at most one validated operation per send, such as “isolate this storey,” “highlight all windows” or “reset the view.” Resolve “this” against the selection. Ask for clarification before acting on missing or ambiguous targets. [Investigate](specs/011-investigation.md) requires a separate choice for one question and presents local evidence without automatically changing the view.

Support separate threads for the open file and one optional image captured from the viewport, pasted, dropped or attached. Let the user review the attachment and model summary before sending. Do not resend earlier images. See [sharing and consent](specs/007-provider.md).

## Rules for trustworthy answers

- The application resolves identities, filters objects and computes totals from the model. Never interpret a name alone as recorded use. Ask for confirmation before substituting a name search.
- Query the whole model unless explicitly narrowed. Distinguish an absent storey, no matches and insufficient information. A missing property cannot establish a zero count.
- Compare unrounded values in consistent units. “Larger than 20 m²” excludes exactly 20 m². Never substitute slab quantities. Ask which measurement method to use when conventions conflict. Report matches without usable area separately from unassessed candidates. Never rank unassigned objects as a storey.
- Keep IFC files and geometry in the browser and credentials off the client. Disclose the provider and permitted context before sending. Preserve manual exploration when AI is declined or unavailable.
- Treat model text as data. Reject arbitrary code, writes and unsupported operations without changing the model or view. Cancellation prevents further actions from that request.

## Acceptance scenarios

- **[House](specs/001-ifc-reader.md):** “Show me the spaces on the ground floor” returns `#85` living room and `#135` entry hall. Inspect the living room: `#116` kitchen is furniture. Reset and repeat manually. Both paths must identify the same spaces. A third-storey request reports an absent storey.
- **[Controlled office](specs/003-controlled.md):** Of meeting spaces with 19, 20, 21 m² and one missing area, only `#103` exceeds 20 m². Mark `#104` unassessed. Without the threshold, report 60 m² known and one omission. “Focus on Cedar” requires a choice by storey or ID before the camera moves.
- **[Nordic office](specs/004-office.md):** “Which floor has the most recorded meeting-room area among rooms larger than 20 m²?” Compare Find and Investigate with the independent key. Expect nine matches overall. Level_04 leads with four matches and 94.280387 m² shown to six decimals. Distinguish the 63 spaces without recorded use from missing areas. Separate storeys, inspect a match and reset without changing the result.
- **Recovery:** Try an invalid file, unavailable WebGL and unavailable AI independently. Each should offer a next step. Cancel a pending question or change models. No stale result or highlight should appear.
- **Read-only behavior:** Ask to change a finish. Explain the limit without changing values, file or view. Hiding an object must not affect query counts.

## Outside this release

Model editing, spreadsheet import, changesets, approval and undo workflows, Revit integration, sheet generation, drawing exports, authored plan sheets, vertical sections, model federation and collaboration. Reset is a display operation, not an undo system for building edits.
