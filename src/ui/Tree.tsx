import {
  useCallback,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { flushSync } from "react-dom";
import {
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  EyeOff,
  Inbox,
  Map as SiteMap,
} from "lucide-react";
import { classIcon } from "./class-icons";
import type { Appearance, Intent } from "../model/contract";
import type { IfcModel } from "../model/reader";
import type { Report } from "../model/query";
import { label, metric } from "./record-format";
import { hierarchy, matchingBranches, visibleRows, type TreeRow } from "./tree-model";
import "./tree.css";

function revealPath(open: Set<TreeRow>, row: TreeRow) {
  let next = open;
  for (let branch = row.parent; branch; branch = branch.parent) {
    if (next.has(branch)) continue;
    if (next === open) next = new Set(open);
    next.add(branch);
  }
  return next;
}

// Render the current scroll page with one page of overscan on each side.
const pageSize = 64;

interface TreeProps {
  report: Report;
  model: IfcModel;
  view: Appearance;
  run: (intent: Intent) => void;
}

export function Tree({ model, view, run, report }: TreeProps) {
  const { ids, criteria } = report;
  const detailed = criteria.ifcClass === "IfcSpace" || !!criteria.property;
  const rowHeight = detailed ? 42 : 34;
  const pageHeight = rowHeight * pageSize;
  const tree = useMemo(() => hierarchy(model), [model]);
  const selected = view.selected === null ? undefined : tree.byId.get(view.selected);
  const [open, setOpen] = useState(() =>
    tree.byId.size <= pageSize * 2
      ? tree.branches
      : new Set(
          [...tree.branches].filter(
            ({ item }) => item?.ifcClass === "IfcSite" || item?.ifcClass === "IfcBuilding",
          ),
        ),
  );
  const [searchOpen, setSearchOpen] = useState(tree.branches);
  const included = useMemo(() => matchingBranches(tree, ids), [tree, ids]);
  const matches = useMemo(() => (included ? new Set(ids) : null), [included, ids]);
  const expanded = included ? searchOpen : open;
  const setExpanded = included ? setSearchOpen : setOpen;
  const rows = useMemo(() => visibleRows(tree, expanded, included), [tree, expanded, included]);
  const scroll = useRef<HTMLDivElement>(null);
  const [scrollPage, setPage] = useState(0);
  const page = Math.min(scrollPage, Math.floor(rows.length / pageSize));
  const start = Math.max(0, page - 1) * pageSize;
  const pending = useRef<TreeRow | undefined>(undefined);

  const scrollToRow = useCallback(
    (index: number) => {
      const list = scroll.current!;
      const top = index * rowHeight;
      if (top < list.scrollTop || top + rowHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = top - (list.clientHeight - rowHeight) / 2;
        setPage(Math.floor(list.scrollTop / pageHeight));
      }
    },
    [rowHeight, pageHeight],
  );

  // Only a new selection should reopen branches; the user can still collapse its ancestors.
  const reveal = useEffectEvent((target: TreeRow) => {
    setOpen((current) => revealPath(current, target));
    if (included?.has(target)) setSearchOpen((current) => revealPath(current, target));
  });
  useLayoutEffect(() => {
    scroll.current!.scrollTop = 0;
    setPage(0);
    setSearchOpen(tree.branches);
  }, [ids, tree]);
  useLayoutEffect(() => {
    pending.current = selected;
    if (selected) reveal(selected);
  }, [selected, ids]);
  useLayoutEffect(() => {
    if (!pending.current) return;
    const index = rows.indexOf(pending.current);
    if (index < 0) return;
    pending.current = undefined;
    scrollToRow(index);
  }, [rows, selected, scrollToRow]);

  function toggle(row: TreeRow) {
    const next = new Set(expanded);
    if (!next.delete(row)) next.add(row);
    setExpanded(next);
  }
  function navigate(event: KeyboardEvent, row: TreeRow, index: number, branch: boolean) {
    let next = index;
    switch (event.key) {
      case "ArrowDown":
        next++;
        break;
      case "ArrowUp":
        next--;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = rows.length - 1;
        break;
      case "ArrowRight":
        if (branch && !expanded.has(row)) toggle(row);
        else if (branch) next++;
        break;
      case "ArrowLeft":
        if (branch && expanded.has(row)) toggle(row);
        else if (row.parent) next = rows.indexOf(row.parent);
        break;
      default:
        return;
    }
    event.preventDefault();
    if (next === index || !rows[next]) return;
    // Home, End and parent jumps can target a row outside the mounted window.
    flushSync(() => scrollToRow(next));
    scroll.current?.querySelector<HTMLButtonElement>(`[data-row="${next}"]`)?.focus();
  }

  return (
    <div className="model-tree matches">
      <div className="tree-tools">
        <span>Model hierarchy</span>
        <button
          title="Expand all"
          aria-label="Expand all"
          onClick={() => setExpanded(tree.branches)}
        >
          <ChevronsUpDown />
        </button>
        <button
          title="Collapse all"
          aria-label="Collapse all"
          onClick={() => setExpanded(new Set())}
        >
          <ChevronsDownUp />
        </button>
      </div>
      <div
        className="tree-scroll"
        ref={scroll}
        onScroll={(e) => setPage(Math.floor(e.currentTarget.scrollTop / pageHeight))}
      >
        {rows.length === 0 ? (
          <p role="status">
            {included
              ? "No matches. Try another name, IFC class or STEP ID."
              : "No objects in this model."}
          </p>
        ) : (
          <ul
            aria-label="Model hierarchy"
            style={{ height: rows.length * rowHeight, paddingTop: start * rowHeight }}
          >
            {rows.slice(start, (page + 2) * pageSize).map((row, offset) => {
              const index = start + offset;
              const { item } = row;
              const name = item ? label(model, item.id) : "Unassigned";
              const branch =
                !!row.children && (!included || row.children.some((child) => included.has(child)));
              const siteGroup =
                item?.ifcClass === "IfcSite" &&
                row.children?.some((child) => child.item?.ifcClass === "IfcSite");
              const isOpen = expanded.has(row);
              const action = isOpen ? "Collapse" : "Expand";
              const hidden =
                item &&
                (view.hidden.has(item.id) || (view.isolated && !view.isolated.has(item.id)));
              const match = item && (!matches || matches.has(item.id));
              const value =
                match && detailed && metric(model, item.id, criteria.property, criteria.method);
              return (
                <li
                  key={item?.id ?? "unassigned"}
                  aria-level={row.depth + 1}
                  style={{
                    height: rowHeight,
                    gridTemplateColumns: `min(${row.depth * 16}px, 34%) 24px minmax(0, 1fr)`,
                  }}
                  onKeyDown={(event) => navigate(event, row, index, branch)}
                >
                  {item && branch && (
                    <button
                      className="tree-toggle"
                      title={`${action} ${name}`}
                      aria-label={`${action} branch ${item.id}`}
                      aria-expanded={isOpen}
                      onClick={() => toggle(row)}
                    >
                      <ChevronRight />
                    </button>
                  )}
                  {item ? (
                    <button
                      className="tree-item"
                      data-match={match}
                      data-row={index}
                      aria-pressed={row === selected}
                      title={`${name} · ${item.ifcClass} · #${item.id}`}
                      data-element={item.id}
                      onClick={() => run({ action: "focus", id: item.id })}
                    >
                      {hidden ? (
                        <EyeOff aria-label="Hidden" />
                      ) : siteGroup ? (
                        <SiteMap />
                      ) : (
                        classIcon(item.ifcClass)
                      )}
                      <span>
                        {name}
                        {value && <small title={value}>{value}</small>}
                      </span>
                      <code>#{item.id}</code>
                    </button>
                  ) : (
                    <button
                      className="tree-unassigned"
                      data-row={index}
                      aria-expanded={isOpen}
                      onClick={() => toggle(row)}
                    >
                      <ChevronRight />
                      <Inbox />
                      {name}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
