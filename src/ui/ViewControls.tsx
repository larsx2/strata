import { EyeOff, RotateCcw, Scan } from "lucide-react";
import type { IfcIdentity, IfcModel } from "../model/reader";
import type { Cut } from "../model/section.worker";
import { classColor } from "../viewer/viewport";
import { PlanSettings } from "./FloorPlan";
import { label } from "./record-format";
import type { Control, workspaceCommands } from "./workspace-commands";

function tool({
  label: name,
  key,
  run,
  disabled,
  disabledReason,
  icon: Icon,
  pressed,
  description,
}: Control) {
  const reason = disabled ? disabledReason : undefined;
  return (
    <span key={name} title={reason ? `${name}: ${reason}` : `${description ?? name} (${key})`}>
      <button
        aria-label={name}
        aria-description={reason}
        aria-pressed={pressed}
        disabled={disabled}
        onClick={run}
      >
        {Icon && <Icon />}
      </button>
    </span>
  );
}

export function ViewControls({
  model,
  floors,
  cut,
  changeCut,
  inPlan,
  switchView,
  isolated,
  exitIsolation,
  hiddenCount,
  restoreHidden,
  drawingCount,
  legend,
  controls,
}: {
  model: IfcModel;
  floors: readonly IfcIdentity[];
  cut: Cut;
  changeCut: (next: Cut) => void;
  inPlan: boolean;
  switchView: (plan: boolean) => void;
  isolated: ReadonlySet<number> | null;
  exitIsolation: () => void;
  hiddenCount: number;
  restoreHidden: () => void;
  drawingCount: number;
  legend: readonly string[] | null;
  controls: ReturnType<typeof workspaceCommands>;
}) {
  return (
    <>
      <div className="view-controls">
        <div className="mode" role="group" aria-label="Projection">
          <button aria-pressed={!inPlan} title="3D model (P)" onClick={() => switchView(false)}>
            3D
          </button>
          <button aria-pressed={inPlan} title="Floor plan (P)" onClick={() => switchView(true)}>
            2D
          </button>
        </div>
        {inPlan && <PlanSettings model={model} floors={floors} cut={cut} change={changeCut} />}
        {isolated ? (
          <div className="mode isolation-status">
            <Scan />
            <span role="status">
              {controls.onlyId !== undefined
                ? `Only ${label(model, controls.onlyId)}`
                : `${isolated.size} isolated`}
            </span>
            <button onClick={exitIsolation} title="Return to the previous visibility (I)">
              Exit isolation
            </button>
          </div>
        ) : (
          controls.modes.length > 0 && (
            <div className="mode" role="group" aria-label="Building view">
              {controls.modes.map(
                ({ label: name, key, icon: Icon, run: choose, pressed, description }) => (
                  <button
                    key={name}
                    title={`${description} (${key})`}
                    aria-pressed={pressed}
                    onClick={choose}
                  >
                    {Icon && <Icon />}
                    {name}
                  </button>
                ),
              )}
            </div>
          )
        )}
        {!isolated && hiddenCount > 0 && (
          <button className="restore-hidden" onClick={restoreHidden}>
            <EyeOff /> {hiddenCount} hidden <span>Show all</span>
          </button>
        )}
      </div>
      {drawingCount > 0 && (
        <p className="drawing-status" role="status">
          Drawing {drawingCount} more elements…
        </p>
      )}
      <div className="display-tools">{controls.displayTools.map(tool)}</div>
      {legend && (
        <div className="legend" aria-label="IFC class colors">
          {legend.map((c) => (
            <div key={c}>
              <i style={{ backgroundColor: classColor(c) }} />
              {c}
            </div>
          ))}
        </div>
      )}
      <button
        className="reset-view"
        title="Restore visibility, display and camera (R)"
        aria-keyshortcuts="R"
        onClick={controls.reset.run}
      >
        <RotateCcw /> {controls.reset.label}
      </button>
      <div className="camera">{controls.camera.map(tool)}</div>
    </>
  );
}
