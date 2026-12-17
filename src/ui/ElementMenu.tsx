import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Eye, EyeOff, Focus, Info, Scan } from "lucide-react";
import type { Appearance, Intent } from "../model/contract";

interface Props {
  target: { id: number; x: number; y: number };
  name: string;
  view: Appearance;
  drawable: boolean;
  run: (intent: Intent) => void;
  exitIsolation: () => void;
  close: () => void;
}

export function ContextMenu({
  target,
  label,
  close,
  children,
}: {
  target: { x: number; y: number };
  label: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { x, y } = target;
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.style.left = `${Math.max(8, Math.min(x, innerWidth - dialog.offsetWidth - 8))}px`;
    dialog.style.top = `${Math.max(8, Math.min(y, innerHeight - dialog.offsetHeight - 8))}px`;
    return () => dialog.close();
  }, [x, y]);
  return (
    <dialog
      ref={ref}
      className="element-menu"
      aria-label={label}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        const buttons = Array.from(e.currentTarget.querySelectorAll("button"));
        const i = buttons.findIndex((b) => b === document.activeElement);
        buttons[(i + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
      }}
    >
      {children}
    </dialog>
  );
}

export function ElementMenu({ target, name, view, drawable, run, exitIsolation, close }: Props) {
  const { id } = target;
  const isolated = view.isolated?.has(id);
  const hidden = view.hidden.has(id) || (view.isolated && !isolated);
  function choose(action: Intent["action"]) {
    close();
    run({ action, id });
  }
  return (
    <ContextMenu target={target} label={`Actions for ${name} #${id}`} close={close}>
      <div>
        <span>{name}</span>
        <code>#{id}</code>
      </div>
      {(!drawable || (!hidden && view.selected !== id)) && (
        <button onClick={() => choose("inspect")}>
          <Info />
          Inspect
        </button>
      )}
      {drawable && (
        <button onClick={() => choose("focus")}>
          <Focus />
          Focus
        </button>
      )}
      {drawable &&
        (hidden ? (
          <button onClick={() => choose("inspect")}>
            <Eye />
            Show
          </button>
        ) : (
          (!isolated || view.isolated?.size !== 1) && (
            <button onClick={() => choose("hide")}>
              <EyeOff />
              Hide
            </button>
          )
        ))}
      {drawable && (!isolated || view.isolated?.size !== 1) && (
        <button onClick={() => choose("isolate")}>
          <Scan />
          Isolate
        </button>
      )}
      {view.isolated && (
        <button
          onClick={() => {
            close();
            exitIsolation();
          }}
        >
          <Eye />
          Exit isolation
        </button>
      )}
    </ContextMenu>
  );
}
