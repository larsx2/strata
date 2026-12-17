import wasm from "web-ifc/web-ifc.wasm?url";
import sample from "../../fixtures/models/Building-Architecture.ifc?url";
import { extractSurfaces, type Drawing, type Surfaces } from "./drawing";
import { IfcReadError, withIfc } from "./reader";
import { storeyPlacements } from "./storey-placements";

export type { Drawing };
export type DrawingResult = { drawing: Drawing } | { error: string };
export type DrawingMessage = DrawingResult | { objectCount: number } | { rest: Surfaces };

function send(message: DrawingMessage, { buffers }: Surfaces) {
  const transfer: Transferable[] = [];
  for (const { vertices, indices } of buffers.values())
    transfer.push(vertices.buffer, indices.buffer);
  postMessage(message, { transfer });
}

self.onmessage = async ({ data: file }: MessageEvent<File | string | null>) => {
  try {
    const source = file instanceof File ? file : await fetch(file ? `/api/models/${file}` : sample);
    if (source instanceof Response && !source.ok) {
      postMessage({ error: "Model unavailable. Run mise run fetch-models and reload." });
      return;
    }
    let shared = false;
    const { model, surfaces, placements } = await withIfc(
      new Uint8Array(await source.arrayBuffer()),
      (model, api, handle) => {
        postMessage({ objectCount: model.objects.size });
        const placements = storeyPlacements(api, handle);
        const surfaces = extractSurfaces(model, api, handle, (ready) => {
          shared = true;
          send({ drawing: { ...ready, storeyPlacements: placements } }, ready);
        });
        return { model, surfaces, placements };
      },
      wasm,
    );
    if (shared) send({ rest: surfaces }, surfaces);
    else if (surfaces.parts.length)
      send(
        { drawing: { model, ...surfaces, storeyPlacements: placements, pending: [] } },
        surfaces,
      );
    else postMessage({ error: "No drawable surfaces. Export IFC4 with 3D geometry." });
  } catch (error) {
    const schema = error instanceof IfcReadError && error.code === "unsupported-schema";
    postMessage({
      error: schema ? error.message : "Cannot open this model. Choose a complete IFC4 export.",
    });
  }
};
