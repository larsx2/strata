import { CircleHelp, Info, PanelLeftClose } from "lucide-react";
import { tabs, type Tab } from "./workspace-commands";

export function Rail({
  tab,
  open,
  show,
  details,
  help,
  collapsed,
  setCollapsed,
}: {
  tab: Tab;
  open: boolean;
  show: (tab: Tab) => void;
  details: { open: boolean; show: () => void } | null;
  help: () => void;
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
}) {
  return (
    <nav aria-label="Workspace" className="rail">
      {tabs.map(({ name, icon: Icon, key }) => (
        <button
          key={name}
          aria-keyshortcuts={key}
          aria-label={name}
          aria-pressed={open && tab === name}
          onClick={() => show(name)}
        >
          <Icon />
          <span>
            {name} <kbd>{key}</kbd>
          </span>
        </button>
      ))}
      {details && (
        <button aria-label="Element details" aria-pressed={details.open} onClick={details.show}>
          <Info />
          <span>Details</span>
        </button>
      )}
      <button
        className="rail-help"
        aria-label="Keyboard shortcuts"
        title="Keyboard shortcuts (?)"
        onClick={help}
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
  );
}
