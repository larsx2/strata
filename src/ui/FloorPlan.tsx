import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useState,
  useRef,
  type RefObject,
} from "react";
import type { Drawing } from "../model/drawing";
import type { Appearance } from "../model/contract";
import type { FloorPlan } from "../model/section";
import type { Cut } from "../model/section.worker";
import type { IfcIdentity, IfcModel } from "../model/reader";
import { storeyName } from "../model/query";
import { createPlanViewport, type PlanViewport } from "../viewer/plan";

// The lowest level can be a foundation. Prefer a room-bearing level near project zero.
export function defaultPlanCut(model: IfcModel, floors: readonly IfcIdentity[]): Cut {
  const occupied = new Set<number>();
  for (const item of model.spatial.values()) {
    if (item.ifcClass !== "IfcSpace") continue;
    const storey = model.storeys.get(item.id);
    if (storey !== undefined) occupied.add(storey);
  }
  const rooms = floors.filter((floor) => occupied.has(floor.id));
  const candidates = rooms.length ? rooms : floors;
  const ground = candidates.find((floor) => (model.elevations.get(floor.id) ?? -Infinity) >= 0);
  return { storey: (ground ?? candidates[0])?.id ?? null, height: 1.2 };
}

export function PlanSettings({
  model,
  floors,
  cut,
  change,
}: {
  model: IfcModel;
  floors: readonly IfcIdentity[];
  cut: Cut;
  change: (next: Cut) => void;
}) {
  return (
    <div className="mode plan-settings">
      {floors.length > 0 && (
        <select
          aria-label="Plan storey"
          value={cut.storey ?? ""}
          onChange={(event) => change({ ...cut, storey: Number(event.currentTarget.value) })}
        >
          {floors.map((floor) => (
            <option key={floor.id} value={floor.id}>
              {storeyName(model, floor.id)}
            </option>
          ))}
        </select>
      )}
      <label title="Horizontal cut above the storey">
        Cut
        <input
          type="number"
          aria-label="Cut height in metres"
          min="0"
          step="0.1"
          required
          defaultValue={cut.height}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          onBlur={(event) => {
            const input = event.currentTarget;
            if (!input.validity.valid) {
              input.value = String(cut.height);
              return;
            }
            if (input.valueAsNumber !== cut.height) change({ ...cut, height: input.valueAsNumber });
          }}
        />{" "}
        m
      </label>
    </div>
  );
}

// Keep recent plans across 3D visits, but release the worker's copy of the meshes.
export function useSection(drawing: Drawing, cut: Cut | null) {
  const [cache, setCache] = useState(() => new Map<string, FloorPlan>());
  const worker = useRef<Worker | null>(null);
  const [failed, setFailed] = useState(false);
  const enabled = cut !== null && drawing.pending.length === 0;
  const key = cut && `${cut.storey}:${cut.height}`;
  const plan = key ? cache.get(key) : undefined;
  useEffect(() => {
    if (!enabled) return;
    return () => {
      worker.current?.terminate();
      worker.current = null;
      setFailed(false);
    };
  }, [enabled, drawing]);
  useEffect(() => {
    if (!enabled || !key || plan || failed) return;
    if (!worker.current) {
      const reader = new Worker(new URL("../model/section.worker.ts", import.meta.url), {
        type: "module",
      });
      worker.current = reader;
      reader.onerror = () => setFailed(true);
      const { parts, buffers, model, storeyPlacements } = drawing;
      reader.postMessage({
        source: [{ parts, buffers }, model.storeys, model.elevations, storeyPlacements],
      });
    }
    const reader = worker.current;
    reader.onmessage = ({ data }: MessageEvent<{ cut: Cut; plan: FloorPlan }>) => {
      if (data.cut.storey !== cut.storey || data.cut.height !== cut.height) return;
      const next = new Map(cache);
      if (next.size >= 6) next.delete(next.keys().next().value!);
      next.set(key, data.plan);
      setCache(next);
    };
    reader.postMessage(cut);
    return () => {
      reader.onmessage = null;
    };
  }, [drawing, cut, enabled, key, plan, cache, failed]);
  return { plan, failed };
}

interface Props {
  drawing: Drawing;
  plan: FloorPlan;
  view: Appearance;
  controller: RefObject<PlanViewport | null>;
  select: (id: number | null) => void;
  context: (id: number, x: number, y: number) => void;
}

export function PlanCanvas({ drawing, plan, view, controller, select, context }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { model } = drawing;
  const pick = useEffectEvent(select);
  const menu = useEffectEvent(context);
  useLayoutEffect(() => {
    const viewport = createPlanViewport(canvas.current!, model, pick, menu);
    controller.current = viewport;
    return () => {
      viewport.dispose();
      controller.current = null;
    };
  }, [model, controller]);
  useLayoutEffect(() => {
    controller.current!.update(view);
  }, [controller, view]);
  useLayoutEffect(() => {
    controller.current!.setPlan(plan);
  }, [controller, plan]);
  const visible = plan.shapes.some(
    ({ id }) => !view.hidden.has(id) && (!view.isolated || view.isolated.has(id)),
  );
  return (
    <>
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label="Floor plan. Drag or use arrows to pan, plus and minus to zoom, F to fit."
      />
      {!visible && (
        <p className="plan-status" role="status">
          {!Number.isFinite(plan.y)
            ? "Storey height unavailable"
            : plan.shapes.length
              ? "No visible objects at this cut"
              : "No geometry at this cut"}
        </p>
      )}
    </>
  );
}
