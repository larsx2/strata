import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ArrowDown, ArrowUp, Keyboard, Search, X, type LucideIcon } from "lucide-react";
import "./commands.css";

export type Command = {
  label: string;
  key: string;
  group: string;
  run: () => void;
  disabled?: boolean;
  disabledReason?: string;
  icon?: LucideIcon;
};

type Mode = "palette" | "help" | null;
type Props = {
  commands: readonly Command[];
  mode: Mode;
  setMode: (mode: Mode) => void;
};

export function Commands({ commands, mode, setMode }: Props) {
  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    const { target, key } = event;
    if (
      mode ||
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      (event.shiftKey && key !== "?" && key !== "+") ||
      (target instanceof HTMLElement &&
        (target.isContentEditable || target.closest('input, textarea, select, [role="dialog"]'))) ||
      document.querySelector(
        'dialog[open], [aria-modal="true"]:not(dialog, [hidden], [aria-hidden="true"])',
      )
    )
      return;

    if (event.ctrlKey || event.metaKey) {
      if (event.ctrlKey === event.metaKey || key.toLowerCase() !== "k") return;
      event.preventDefault();
      if (!event.repeat) setMode("palette");
      return;
    }
    const pressed = key === "=" ? "+" : key.toLowerCase();
    if (event.repeat && pressed !== "+" && pressed !== "-") return;
    if (pressed === "?") {
      event.preventDefault();
      setMode("help");
      return;
    }
    const command = commands.find((item) => item.key.toLowerCase() === pressed);
    if (command && !command.disabled) {
      event.preventDefault();
      command.run();
    }
  });
  useEffect(() => {
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  return mode && <CommandDialog key={mode} commands={commands} mode={mode} setMode={setMode} />;
}

function CommandDialog({ commands, mode, setMode }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  function close() {
    dialog.current?.close();
    setMode(null);
  }
  const dismiss = (
    <button type="button" aria-label="Close" onClick={close}>
      <X />
    </button>
  );
  return (
    <dialog
      ref={dialog}
      className="commands"
      data-mode={mode}
      aria-label={mode === "palette" ? "Command palette" : "Keyboard shortcuts"}
      onCancel={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      {mode === "palette" ? (
        <Palette
          commands={commands}
          close={dismiss}
          help={() => setMode("help")}
          run={(command) => {
            // Release modal focus before an action focuses another control.
            close();
            command.run();
          }}
        />
      ) : (
        <>
          <div className="commands-bar">
            <Keyboard />
            <h2>Keyboard shortcuts</h2>
            {dismiss}
          </div>
          <Reference commands={commands} />
        </>
      )}
    </dialog>
  );
}

function commandLabel({ label, disabled, disabledReason }: Command) {
  return (
    <span>
      {label}
      {disabled && disabledReason && <small>{disabledReason}</small>}
    </span>
  );
}

function Palette({
  commands,
  close,
  help,
  run,
}: {
  commands: readonly Command[];
  close: ReactNode;
  help: () => void;
  run: (command: Command) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const { groups, enabled } = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/);
    const matches = query
      ? commands.filter(({ group, label, key }) => {
          const text = `${group} ${label} ${key}`.toLowerCase();
          return terms.every((term) => text.includes(term));
        })
      : commands;
    const groups = Map.groupBy(matches, (command) => command.group);
    const enabled: Command[] = [];
    for (const items of groups.values()) {
      for (const item of items) if (!item.disabled) enabled.push(item);
    }
    return { groups, enabled };
  }, [commands, query]);
  const active = enabled.find((command) => command.key === selected) ?? enabled[0];
  const optionId = (command: Command) => `${id}-${command.key}`;

  return (
    <>
      <div className="commands-bar">
        <Search />
        <input
          role="combobox"
          aria-label="Search commands"
          placeholder="Search commands…"
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          aria-expanded="true"
          aria-controls={id}
          aria-activedescendant={active && optionId(active)}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelected("");
            document.getElementById(id)?.scrollTo(0, 0);
          }}
          onKeyDown={(event) => {
            if (
              !active ||
              event.nativeEvent.isComposing ||
              event.altKey ||
              event.ctrlKey ||
              event.metaKey ||
              event.shiftKey
            )
              return;
            if (event.key === "Enter") {
              event.preventDefault();
              run(active);
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const step = event.key === "ArrowDown" ? 1 : -1;
              const next =
                enabled[(enabled.indexOf(active) + step + enabled.length) % enabled.length]!;
              setSelected(next.key);
              document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
        {close}
      </div>
      <div role="listbox" aria-label="Commands" id={id} className="commands-list">
        {Array.from(groups, ([group, items]) => (
          <div key={group} role="group" aria-label={group}>
            <div className="commands-group" aria-hidden="true">
              {group}
            </div>
            {items.map((item) => (
              <button
                type="button"
                role="option"
                key={item.key}
                id={optionId(item)}
                aria-label={item.label}
                aria-description={item.disabled ? item.disabledReason : undefined}
                aria-selected={item === active}
                disabled={item.disabled}
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => {
                  if (item !== active && !item.disabled) setSelected(item.key);
                }}
                onClick={() => run(item)}
              >
                {item.icon && <item.icon />}
                {commandLabel(item)}
                <kbd>{item.key}</kbd>
              </button>
            ))}
          </div>
        ))}
      </div>
      <div role="status">
        {groups.size === 0 && "No matching commands. Try a different name or shortcut."}
      </div>
      <div className="commands-footer">
        <span>
          <kbd>
            <ArrowUp />
          </kbd>
          <kbd>
            <ArrowDown />
          </kbd>{" "}
          Navigate
        </span>
        <span>
          <kbd>Enter</kbd> Run
        </span>
        <button type="button" onClick={help}>
          <kbd>?</kbd> Shortcuts
        </button>
      </div>
    </>
  );
}

function Reference({ commands }: { commands: readonly Command[] }) {
  const groups = Map.groupBy(commands, (item) => item.group);
  return (
    <div className="commands-reference" role="region" aria-label="Shortcut reference" tabIndex={0}>
      <div>
        <section>
          <h3>Commands</h3>
          <dl>
            <dt>Command palette</dt>
            <dd>
              <kbd>Cmd</kbd> or <kbd>Ctrl</kbd> + <kbd>K</kbd>
            </dd>
            <dt>Keyboard shortcuts</dt>
            <dd>
              <kbd>?</kbd>
            </dd>
          </dl>
        </section>
        {Array.from(groups, ([group, items]) => (
          <section key={group}>
            <h3>{group}</h3>
            <dl>
              {items.map((item) => (
                <div key={item.key}>
                  <dt>{commandLabel(item)}</dt>
                  <dd>
                    <kbd>{item.key}</kbd>
                    {item.key === "+" && (
                      <>
                        {" "}
                        or <kbd>=</kbd>
                      </>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <section>
          <h3>With the 3D view focused</h3>
          <dl>
            <dt>Pan</dt>
            <dd>
              <kbd>Arrow keys</kbd>
            </dd>
            <dt>Orbit</dt>
            <dd>
              <kbd>Shift</kbd> + <kbd>Arrow keys</kbd>
            </dd>
          </dl>
        </section>
        <section>
          <h3>Mouse</h3>
          <dl>
            <dt>Select object</dt>
            <dd>Click</dd>
            <dt>Object actions</dt>
            <dd>Right-click</dd>
            <dt>Orbit</dt>
            <dd>Drag</dd>
            <dt>Pan</dt>
            <dd>Right-drag</dd>
            <dt>Zoom</dt>
            <dd>Scroll</dd>
          </dl>
        </section>
        <section>
          <h3>In the message box</h3>
          <dl>
            <dt>Send</dt>
            <dd>
              <kbd>Enter</kbd>
            </dd>
            <dt>New line</dt>
            <dd>
              <kbd>Shift</kbd> + <kbd>Enter</kbd>
            </dd>
          </dl>
        </section>
      </div>
    </div>
  );
}
