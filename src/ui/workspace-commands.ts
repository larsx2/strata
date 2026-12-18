import {
  Eye,
  EyeOff,
  Focus,
  FolderOpen,
  Highlighter,
  House,
  Layers,
  MessageSquareText,
  Minus,
  Palette,
  PanelLeftClose,
  PanelsTopLeft,
  Plus,
  RotateCcw,
  Scan,
  ScanSearch,
  UnfoldVertical,
  X,
} from "lucide-react";
import type { Appearance, Intent } from "../model/contract";
import type { Command } from "./Commands";

export const tabs = [
  { name: "Find", icon: ScanSearch, key: "1" },
  { name: "Ask", icon: MessageSquareText, key: "2" },
] as const;
export type Tab = (typeof tabs)[number]["name"];
export type Control = Command & { pressed?: boolean; description?: string };

interface Camera {
  zoom(factor: number): void;
  fit(): void;
}

interface Inputs {
  view: Appearance;
  inPlan: boolean;
  exploded: boolean;
  collapsed: boolean;
  separable: boolean;
  selected: boolean;
  hidden: boolean;
  camera: { readonly current: Camera | null };
  run: (intent: Intent) => unknown;
  explode: () => void;
  setCutaway: (cutaway: boolean) => void;
  switchView: (plan: boolean) => void;
  show: (tab: Tab) => void;
  setCollapsed: (collapsed: boolean) => void;
  openFile: () => void;
  exitIsolation: () => void;
  clearSelection: () => void;
}

export function workspaceCommands({
  view,
  inPlan,
  exploded,
  collapsed,
  separable,
  selected,
  hidden,
  camera: active,
  run,
  explode,
  setCutaway,
  switchView,
  show,
  setCollapsed,
  openFile,
  exitIsolation,
  clearSelection,
}: Inputs) {
  const { isolated } = view;
  const onlyId = isolated?.size === 1 ? isolated.values().next().value : undefined;
  const colorByClass: Control = {
    group: "View",
    label: "Color by class",
    key: "C",
    icon: Palette,
    pressed: view.colored,
    run: () => run({ action: "color" }),
  };
  const appearance: Control[] = [
    {
      group: "View",
      label: "Explode components",
      key: "E",
      icon: UnfoldVertical,
      pressed: exploded,
      description: exploded ? "Reassemble components" : "Explode components",
      run: explode,
    },
    colorByClass,
    {
      group: "View",
      label: "Separate floors",
      key: "S",
      icon: Layers,
      disabled: !separable,
      disabledReason: "Requires two storeys at different elevations.",
      pressed: view.separated,
      description: view.separated ? "Rejoin floors" : "Separate floors",
      run: () => run({ action: "separate" }),
    },
  ];
  const reset: Command = {
    group: "View",
    label: "Reset view",
    key: "R",
    icon: RotateCcw,
    run: () => run({ action: "reset" }),
  };
  const camera: Control[] = [
    {
      group: "Camera",
      label: "Zoom in",
      key: "+",
      icon: Plus,
      run: () => active.current?.zoom(1.25),
    },
    {
      group: "Camera",
      label: "Zoom out",
      key: "-",
      icon: Minus,
      run: () => active.current?.zoom(0.8),
    },
    {
      group: "Camera",
      label: "Fit model",
      key: "F",
      icon: Focus,
      run: () => active.current?.fit(),
    },
  ];
  const modes: Control[] =
    inPlan || exploded || isolated
      ? []
      : [
          {
            group: "View",
            label: "Exterior",
            description: "Show the roof and solid walls",
            key: "B",
            icon: House,
            pressed: !view.cutaway,
            run: () => setCutaway(false),
          },
          {
            group: "View",
            label: "Interior",
            description: "Look through walls and pick rooms",
            key: "V",
            icon: PanelsTopLeft,
            pressed: view.cutaway,
            run: () => setCutaway(true),
          },
        ];
  const visibility: Command = {
    group: "Selection",
    label: hidden ? "Show selected" : "Hide selected",
    key: "X",
    icon: hidden ? Eye : EyeOff,
    disabled: !selected || (onlyId === view.selected && !hidden),
    run: () => run({ action: hidden ? "inspect" : "hide", target: "selection" }),
  };
  const isolation: Command = {
    group: "Selection",
    label: isolated ? "Exit isolation" : "Isolate selected",
    key: "I",
    icon: Scan,
    disabled: !isolated && !selected,
    run: isolated ? exitIsolation : () => run({ action: "isolate", target: "selection" }),
  };
  const displayTools = inPlan ? [colorByClass] : appearance;
  const commands: Command[] = [
    ...tabs.map(({ name, icon, key }) => ({
      group: "Workspace",
      label: name,
      key,
      icon,
      run: () => show(name),
    })),
    {
      group: "Workspace",
      label: "Toggle panel",
      key: "]",
      icon: PanelLeftClose,
      run: () => setCollapsed(!collapsed),
    },
    { group: "Workspace", label: "Open IFC", key: "O", icon: FolderOpen, run: openFile },
    {
      group: "View",
      label: inPlan ? "Show 3D model" : "Show 2D floor plan",
      key: "P",
      run: () => switchView(!inPlan),
    },
    ...modes,
    ...displayTools,
    {
      group: "Selection",
      label: "Keep selection highlighted",
      key: "H",
      icon: Highlighter,
      disabled: !selected,
      run: () => run({ action: "highlight", target: "selection" }),
    },
    reset,
    ...camera,
    {
      group: "Selection",
      label: "Focus selected",
      key: "Z",
      icon: Focus,
      disabled: !selected,
      run: () => run({ action: "focus", target: "selection" }),
    },
    visibility,
    isolation,
    {
      group: "Selection",
      label: "Clear selection",
      key: "Escape",
      icon: X,
      disabled: view.selected === null,
      run: clearSelection,
    },
  ];
  return { commands, modes, displayTools, camera, reset, isolation, onlyId };
}
