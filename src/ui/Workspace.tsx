import {
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ChevronLeft,
  CircleHelp,
  EyeOff,
  Info,
  PanelLeftClose,
  RotateCcw,
  Scan,
} from "lucide-react";
import { canSeparate, dispatch, initialView, type Outcome } from "../assistant/dispatch";
import { modelContext } from "../assistant/context";
import type { Intent } from "../model/contract";
import type { Drawing } from "../model/drawing.worker";
import { floorList, query, type Report } from "../model/query";
import type { Cut } from "../model/section.worker";
import { defaultPlanCut, PlanCanvas, PlanSettings, useSection } from "./FloorPlan";
import type { PlanViewport } from "../viewer/plan";
import { classColor, createViewport, type Viewport } from "../viewer/viewport";
import { Results } from "./Records";
import { label, metres } from "./record-format";
import { Inspector } from "./Inspector";
import { ElementMenu } from "./ElementMenu";
import { positionDimensions } from "./dimensions";
import type { OrthographicCamera, Vector3 } from "three";
import { isometric, worldSpans } from "./isometric";
import { Assistant, type ActionResult } from "./Assistant";
import { Commands } from "./Commands";
import { drawableClasses } from "./drawable";
import { Notice } from "./Notice";
import { tabs, workspaceCommands, type Control, type Tab } from "./workspace-commands";
import "./workspace.css";

const roomClasses = new Set(["IfcSpace"]);
const compactLayout = matchMedia("(max-width: 1100px)");
function watchLayout(update: () => void) {
  compactLayout.addEventListener("change", update);
  return () => compactLayout.removeEventListener("change", update);
}

function tool({
  label,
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
    <span key={label} title={reason ? `${label}: ${reason}` : `${description ?? label} (${key})`}>
      <button
        aria-label={label}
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

export function Workspace({ drawing, openFile }: { drawing: Drawing; openFile: () => void }) {
  const { model } = drawing;
  const canvas = useRef<HTMLCanvasElement>(null);
  const dimensions = useRef<SVGSVGElement>(null);
  const viewport = useRef<Viewport | null>(null);
  const planView = useRef<PlanViewport | null>(null);
  const floors = useMemo(() => floorList(model), [model]);
  const [inPlan, setInPlan] = useState(false);
  const defaultCut = useMemo(() => defaultPlanCut(model, floors), [model, floors]);
  const [cut, setCut] = useState(defaultCut);
  const { plan, failed: sectionFailed } = useSection(drawing, inPlan ? cut : null);
  const active = inPlan ? planView : viewport;
  const cameraAction = useRef<"fit" | "focus" | undefined>(undefined);
  const pending = useRef<AbortController | null>(null);
  const [view, setView] = useState(initialView);
  const [resultsOnly, setResultsOnly] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [menu, setMenu] = useState<{ id: number; x: number; y: number } | null>(null);
  const [notice, setNotice] = useState<Outcome | null>(null);
  const [tab, setTab] = useState<Tab>("Find");
  const [collapsed, setCollapsed] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const compact = useSyncExternalStore(watchLayout, () => compactLayout.matches);
  const detailsTab = compact && inspecting && view.selected !== null;
  const [modal, setModal] = useState<"palette" | "help" | null>(null);
  const [failed, setFailed] = useState(false);
  const classes = useMemo(
    () => [...new Set(Array.from(model.objects.values(), (i) => i.ifcClass))].sort(),
    [model],
  );
  const [{ report: requested, browsing }, setResults] = useState(() => ({
    report: query(model, { ifcClass: classes.includes("IfcSpace") ? "IfcSpace" : "*" }),
    browsing: true,
  }));
  const { drawable, legend, roofClasses } = useMemo(() => drawableClasses(drawing), [drawing]);
  const unavailable =
    inPlan || exploded || view.isolated ? undefined : view.cutaway ? roofClasses : roomClasses;
  // Only category shortcuts follow the view. Explicit queries always cover the model.
  const blocked = browsing && unavailable?.has(requested.criteria.ifcClass ?? "*");
  const report = useMemo(
    () => (blocked ? query(model, { ifcClass: "*" }) : requested),
    [blocked, model, requested],
  );
  const displayView = useMemo(() => {
    if (!blocked || !view.highlighted.size) return view;
    const highlighted = new Set(view.highlighted);
    for (const id of requested.ids) highlighted.delete(id);
    return { ...view, highlighted };
  }, [blocked, requested, view]);
  const preview = useMemo(
    () => (view.selected === null ? null : isometric(drawing, view.selected)),
    [drawing, view.selected],
  );
  const levels = canSeparate(model);
  function show(next: Tab) {
    setTab(next);
    setCollapsed(false);
    setInspecting(false);
  }
  function showDetails() {
    setInspecting(true);
    if (compactLayout.matches) setCollapsed(false);
  }
  function interrupt() {
    pending.current?.abort();
    setNotice(null);
  }
  function pick(id: number | null) {
    interrupt();
    if (id !== null) {
      showDetails();
      cameraAction.current = "focus";
    }
    setView((previous) => ({ ...previous, selected: id }));
  }
  function followStorey(id: number) {
    const storey = model.storeys.get(id);
    if (storey !== undefined && storey !== cut.storey) setCut({ ...cut, storey });
  }
  function switchView(next: boolean) {
    if (inPlan === next) return;
    pending.current?.abort();
    setInPlan(next);
    if (next && view.selected !== null) followStorey(view.selected);
    if (!next && selected && !hidden) cameraAction.current = "focus";
  }
  const onPick = useEffectEvent(pick);
  const annotate = useEffectEvent((camera: OrthographicCamera, offset: Vector3) => {
    if (dimensions.current && preview)
      positionDimensions(dimensions.current, preview, camera, offset);
  });
  const mount = useEffectEvent((element: HTMLCanvasElement) =>
    createViewport(element, drawing, onPick, (id, x, y) => setMenu({ id, x, y }), annotate),
  );
  const cancelRequest = useEffectEvent(() => pending.current?.abort());
  useLayoutEffect(() => {
    const element = canvas.current!;
    if (!element.getContext("webgl2", { antialias: true, alpha: true })) {
      setFailed(true);
      return;
    }
    const v = mount(element);
    viewport.current = v;
    return () => {
      cancelRequest();
      v.dispose();
      viewport.current = null;
    };
  }, [model]);
  useLayoutEffect(() => {
    viewport.current?.complete(drawing);
  }, [drawing]);
  useLayoutEffect(() => {
    active.current?.resize();
  }, [collapsed, active]);
  useLayoutEffect(() => {
    const v = active.current;
    if (!v) return;
    if (!inPlan) viewport.current?.update(displayView, exploded);
    if (cameraAction.current === "fit") v.fit();
    if (cameraAction.current === "focus" && displayView.selected !== null)
      v.focus(displayView.selected);
    cameraAction.current = undefined;
  }, [active, inPlan, plan, displayView, exploded]);

  function canIsolate(results: Report) {
    return (
      !results.issue &&
      results.ids.length < model.objects.size &&
      results.ids.some((id) => drawable.has(id) && !view.hidden.has(id))
    );
  }
  function applyResults(next: Report, browsing: boolean, isolate = resultsOnly) {
    setResults({ report: next, browsing });
    const matches = new Set(next.ids.length === model.objects.size ? [] : next.ids);
    const active = isolate && canIsolate(next);
    setResultsOnly(active);
    setView({
      ...view,
      selected:
        active && view.selected !== null && !matches.has(view.selected) ? null : view.selected,
      isolated: active ? matches : resultsOnly ? null : view.isolated,
      highlighted: next.issue ? view.highlighted : matches,
    });
  }
  function search(text: string) {
    interrupt();
    applyResults(query(model, { ifcClass: "*", search: text }), false);
  }
  function run(
    intent: Intent,
    source: "manual" | "chat" | "browse" | "isolate-class" = "manual",
  ): ActionResult {
    const fromChat = source === "chat";
    if (!fromChat) pending.current?.abort();
    const result = dispatch(model, view, intent);
    const clarify = result.kind === "choices" || result.kind === "confirm";
    setNotice(clarify || (!fromChat && result.kind === "message") ? result : null);
    if (result.kind === "report") {
      const browse = source === "browse" || source === "isolate-class";
      applyResults(result.report, browse, resultsOnly || source === "isolate-class");
      const { criteria, ids, total, missing, unknown } = result.report;
      if (!fromChat) show("Find");
      return {
        message: result.message + (missing ? ` · ${missing} missing area` : ""),
        preview: { criteria, ids: ids.slice(0, 3), total, partial: !!(missing || unknown.length) },
      };
    }
    if (result.kind === "display") {
      if (intent.action === "reset") {
        setExploded(false);
        setInPlan(false);
        setCut(defaultCut);
      }
      if (intent.action === "separate") setInPlan(false);
      cameraAction.current = result.camera;
      if (result.view.isolated !== view.isolated) setResultsOnly(false);
      setView(result.view);
      const id = result.view.selected;
      if ((intent.action === "inspect" || intent.action === "focus") && id !== null) {
        if (inPlan && result.camera === "focus") followStorey(id);
        if (!fromChat) showDetails();
        const message = drawable.has(id)
          ? result.message
          : `${result.message} · No drawable geometry to frame.`;
        return { message, element: id };
      }
    }
    return { message: clarify ? "" : result.message };
  }
  function mode(cutaway: boolean) {
    if (cutaway === view.cutaway) return;
    cameraAction.current = "fit";
    interrupt();
    setView({ ...view, cutaway, selected: null });
  }
  const records = { model, view, run };
  const selected = view.selected !== null && drawable.has(view.selected);
  const feedback = notice && <Notice notice={notice} model={model} run={run} />;
  if (failed)
    return (
      <p role="alert">
        WebGL 2 is unavailable. Enable hardware acceleration and reload in a supported browser.
      </p>
    );

  const hidden = view.selected !== null && view.hidden.has(view.selected);
  const isolated = view.isolated;
  function exitIsolation() {
    interrupt();
    setResultsOnly(false);
    setView({ ...view, isolated: null });
  }
  function restoreHidden() {
    interrupt();
    setView({ ...view, hidden: new Set() });
  }
  function changeCut(next: Cut) {
    pending.current?.abort();
    if (next.storey !== cut.storey) cameraAction.current = undefined;
    setCut(next);
  }
  const { commands, modes, displayTools, camera, reset, isolation, onlyId } = workspaceCommands({
    view,
    inPlan,
    exploded,
    collapsed,
    separable: levels,
    selected,
    hidden,
    camera: active,
    run,
    explode: () => {
      pending.current?.abort();
      cameraAction.current = selected && !hidden ? "focus" : "fit";
      setExploded(!exploded);
    },
    setCutaway: mode,
    switchView,
    show,
    setCollapsed,
    openFile,
    exitIsolation,
    clearSelection: () => pick(null),
  });
  return (
    <>
      <section className="viewport" aria-label="Model view">
        <div className="drawing-surface" style={inPlan ? { visibility: "hidden" } : undefined}>
          <canvas
            ref={canvas}
            tabIndex={0}
            aria-label="3D model. Arrows pan, Shift and arrows orbit, plus and minus zoom, F fits the model."
          />
          {preview &&
            !hidden &&
            view.selected !== null &&
            (!isolated || isolated.has(view.selected)) && (
              <svg
                ref={dimensions}
                className="selection-dimensions"
                role="img"
                aria-label="Selected world bounds"
              >
                {(["x", "y", "z"] as const).map((axis, i) => (
                  <g key={axis}>
                    <path />
                    <text>
                      {["W", "H", "L"][i]} {metres.format(preview.spans[axis])} m
                    </text>
                  </g>
                ))}
              </svg>
            )}
        </div>
        {inPlan && (
          <div className="drawing-surface plan-surface">
            {plan ? (
              <PlanCanvas
                drawing={drawing}
                plan={plan}
                view={displayView}
                controller={planView}
                select={pick}
                context={(id, x, y) => setMenu({ id, x, y })}
              />
            ) : (
              <p role="status" className="plan-status">
                {sectionFailed ? "Couldn’t draw this plan. Switch to 3D." : "Preparing floor plan…"}
              </p>
            )}
          </div>
        )}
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
                {onlyId !== undefined
                  ? `Only ${label(model, onlyId)}`
                  : `${isolated.size} isolated`}
              </span>
              <button onClick={exitIsolation} title="Return to the previous visibility (I)">
                Exit isolation
              </button>
            </div>
          ) : (
            modes.length > 0 && (
              <div className="mode" role="group" aria-label="Building view">
                {modes.map(({ label, key, icon: Icon, run, pressed, description }) => (
                  <button
                    key={label}
                    title={`${description} (${key})`}
                    aria-pressed={pressed}
                    onClick={run}
                  >
                    {Icon && <Icon />}
                    {label}
                  </button>
                ))}
              </div>
            )
          )}
          {!isolated && view.hidden.size > 0 && (
            <button className="restore-hidden" onClick={restoreHidden}>
              <EyeOff /> {view.hidden.size} hidden <span>Show all</span>
            </button>
          )}
        </div>
        {drawing.pending.length > 0 && (
          <p className="drawing-status" role="status">
            Drawing {drawing.pending.length} more elements…
          </p>
        )}
        <div className="display-tools">{displayTools.map(tool)}</div>
        {view.colored && (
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
          onClick={reset.run}
        >
          <RotateCcw /> {reset.label}
        </button>
        <div className="camera">{camera.map(tool)}</div>
      </section>
      <aside className="workspace-pane" hidden={collapsed || detailsTab}>
        {tab !== "Ask" && (
          <div className="pane-heading">
            <h2>Find</h2>
            <button
              aria-label="Collapse panel"
              title="Collapse panel (])"
              onClick={() => setCollapsed(true)}
            >
              <ChevronLeft />
            </button>
          </div>
        )}
        <Assistant
          model={model}
          selected={view.selected}
          active={tab === "Ask" && !collapsed && !detailsTab}
          pending={pending}
          context={(prompt) =>
            modelContext(
              model,
              displayView,
              report,
              exploded,
              prompt,
              (id) => (id === view.selected ? preview?.spans : worldSpans(drawing, id)),
              inPlan ? cut : null,
            )
          }
          results={report.ids}
          capture={() => active.current?.capture() ?? Promise.reject(new Error("View not ready"))}
          run={(intent, fromChat) => run(intent, fromChat ? "chat" : "manual")}
          inspect={() => {
            if (view.selected !== null && !report.ids.includes(view.selected)) search("");
            show("Find");
          }}
          clear={() => pick(null)}
          clearNotice={() => setNotice(null)}
          feedback={feedback}
        />
        {tab !== "Ask" && (
          <>
            {feedback}
            <div
              className="panel"
              onContextMenu={(event) => {
                const row = (event.target as HTMLElement).closest<HTMLElement>("[data-element]");
                if (!row) return;
                event.preventDefault();
                const rect = row.getBoundingClientRect();
                setMenu({
                  id: Number(row.dataset.element),
                  x: event.clientX || rect.left,
                  y: event.clientY || rect.bottom,
                });
              }}
            >
              <Results
                {...records}
                classes={classes}
                report={report}
                search={search}
                resultsOnly={resultsOnly}
                canIsolate={canIsolate(report)}
                drawableClasses={legend}
                toggleResults={() => {
                  if (resultsOnly) return exitIsolation();
                  interrupt();
                  applyResults(report, browsing, true);
                }}
                unavailable={unavailable}
              />
            </div>
          </>
        )}
      </aside>
      {view.selected !== null && (!compact || (detailsTab && !collapsed)) && (
        <Inspector
          drawing={drawing}
          preview={preview}
          actions={(id, x, y) => setMenu({ id, x, y })}
          view={view}
          run={run}
          clear={() => pick(null)}
          drawable={selected}
          outsideCut={
            selected && !!plan && !plan.shapes.some((shape) => shape.id === view.selected)
          }
          toggleIsolation={isolation.run}
        />
      )}
      <nav aria-label="Workspace" className="rail">
        {tabs.map(({ name, icon: Icon, key }) => (
          <button
            key={name}
            aria-keyshortcuts={key}
            aria-label={name}
            aria-pressed={!collapsed && !detailsTab && tab === name}
            onClick={() => show(name)}
          >
            <Icon />
            <span>
              {name} <kbd>{key}</kbd>
            </span>
          </button>
        ))}
        {compact && view.selected !== null && (
          <button
            aria-label="Element details"
            aria-pressed={detailsTab && !collapsed}
            onClick={showDetails}
          >
            <Info />
            <span>Details</span>
          </button>
        )}
        <button
          className="rail-help"
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
          onClick={() => setModal("help")}
        >
          <CircleHelp />
        </button>
        <button
          aria-label={collapsed ? "Expand panel" : "Hide panel"}
          title="Toggle panel (])"
          onClick={() => setCollapsed(!collapsed)}
        >
          <PanelLeftClose />
        </button>
      </nav>
      {menu && (
        <ElementMenu
          target={menu}
          name={label(model, menu.id)}
          view={view}
          drawable={drawable.has(menu.id)}
          run={run}
          exitIsolation={exitIsolation}
          close={() => setMenu(null)}
        />
      )}
      <Commands commands={commands} mode={modal} setMode={setModal} />
    </>
  );
}
