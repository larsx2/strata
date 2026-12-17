# Architecture

Strata opens one IFC4 file at a time. The browser owns the model, the 3D scene and the current conversation. The optional local server connects Ask to ChatGPT. Manual exploration needs neither the server’s AI endpoint nor an account.

## From file to selection

1. [The React entry point](../src/ui/main.tsx) starts a disposable [drawing worker](../src/model/drawing.worker.ts) for the sample, a local `File` or a cached example. A user-picked file goes directly to the worker, not through an upload endpoint.
2. [The reader](../src/model/reader.ts) uses web-ifc and local WebAssembly to build a snapshot of product occurrences and their recorded relationships. [Evidence extraction](../src/model/evidence.ts) keeps property origins, quantities, units and source IDs. [The worker](../src/model/drawing.ts) collects mesh placements and transfers triangle buffers to the page. Elements with openings are cut last. If cutting is slow, the page receives the rest of the building first, with a list of the elements still to come, and the remainder in one later message. Parser handles never leave the worker.
3. [Workspace](../src/ui/Workspace.tsx) owns selection, results and appearance. The [Three.js viewer](../src/viewer/) maps each pick back to the same file-local STEP ID used by the tree and inspector. Two windows can share a geometry buffer without sharing an identity. A record with no mesh can still be inspected.

The [floor plan](../specs/012-floor-plan.md) uses the same STEP IDs. A [section worker](../src/model/section.worker.ts) cuts the placed triangles at one world height, independent of 3D display offsets. The [2D canvas](../src/viewer/plan.ts) draws and picks those outlines. Changing storeys does not change the query or infer room areas.

Replacing the file terminates any previous load and discards the workspace, including pending actions, scene resources and chat threads. The tab keeps up to five recent local file references for reopening. A STEP ID from the old workspace has no meaning in the new one.

## From criteria to evidence

[Queries](../src/model/query.ts) run against model records, not visible meshes. [Storey comparisons](../src/model/query.ts) use those same criteria and distinguish unassessed candidates from matches with missing area. Hiding a room or separating storeys cannot change a subtotal.

Manual commands and ordinary Ask actions share an [operation contract](../src/model/contract.ts) and [dispatcher](../src/assistant/dispatch.ts). The dispatcher validates the operation, resolves targets locally and returns a report, clarification, message or display change. Workspace applies the result. The viewer never classifies a room or computes its recorded area.

## Optional ChatGPT requests

The [Vite+ plugin](../src/server/plugin.ts) adds local routes to development and preview servers. `GET /api/models` lists available cached examples and `/api/models/<path>` serves catalog entries. Before sending a draft the browser checks `HEAD /api/chat/ready` without any model data. This detects a missing plugin, not a malicious server. `POST /api/chat` checks loopback, origin, consent, request size and schema before invoking the [local Codex CLI](../src/server/chatCodex.ts) in a temporary directory. The CLI manages sign-in. A static build alone has none of these routes.

- **Ordinary Ask** sends one request with [bounded context](../src/assistant/context.ts). The reply may include one validated operation. The browser runs it after receiving the text, so the prose cannot rely on that operation’s result.
- **Investigate** requires an explicit choice for one question. The [browser loop](../src/assistant/investigation.ts) runs only list or inspect reads and returns bounded summaries. A final claim refers to a completed read and a supported metric. The [evidence card](../src/ui/Finding.tsx) displays local values, not provider prose. Opening a row or applying the result to Find is a user action.

See [sharing and consent](../specs/007-provider.md), [limitations](limitations.md) and [evaluations](evaluations.md) before changing either path.
