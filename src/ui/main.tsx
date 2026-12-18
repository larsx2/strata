import * as S from "effect/Schema";
import { useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ChevronDown, FolderOpen } from "lucide-react";
import { completeDrawing } from "../model/drawing";
import type { DrawingMessage, DrawingResult } from "../model/drawing.worker";
import { Workspace } from "./Workspace";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./style.css";
import "./motion.css";

// A single wheel tick can start and end before the browser paints.
const hideTimers = new WeakMap<HTMLElement, number>();
function showScrollbar({ target }: React.UIEvent) {
  if (!(target instanceof HTMLElement)) return;
  target.classList.add("scrolling");
  window.clearTimeout(hideTimers.get(target));
  hideTimers.set(
    target,
    window.setTimeout(() => target.classList.remove("scrolling"), 2000),
  );
}

type Source = File | string | null;
const disciplines: Record<string, string> = {
  arc: "Architecture",
  arc_ifc4: "Architecture",
  mech_ifc4: "Mechanical",
  str_ifc4: "Structure",
  plumb_ifc4: "Plumbing",
  sprinkle_ifc4: "Sprinklers",
};
function projectName(path: string) {
  return path
    .split("/")[0]!
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
function discipline(path: string) {
  const part = path.split("/")[1]!.replace(/\.ifc$/, "");
  return disciplines[part] ?? part.charAt(0).toUpperCase() + part.slice(1);
}

function ModelLoading({ name, count }: { name: string; count: number | null }) {
  return (
    <div className="model-loading">
      <div role="status" aria-atomic="true">
        <svg
          viewBox="0 0 160 152"
          fill="none"
          stroke="currentColor"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <defs>
            <g id="plan-slab">
              <path d="M20 76 80 106 140 76v5l-60 30-60-30z" fill="#104454" />
              <path d="M80 106v5" />
              <g transform="matrix(1 .5 -1 .5 80 46)">
                <path d="M0 0H60V60H0Z" fill="#102c38" />
                <path
                  d="M20 0v16m0 6v14H0m20 0h13m6 0h21M42 0v20H30m12 16v12m0 6v6"
                  strokeWidth="1.5"
                />
                <path d="M24 40v13h9V40zM24 44h9m-9 4h9" opacity=".65" />
              </g>
            </g>
          </defs>
          <path d="M20 42v74M80 12v32m0 62v38m60-102v74" strokeDasharray="2 4" opacity=".36" />
          <use href="#plan-slab" y="30" className="plan-base" />
          <use href="#plan-slab" className="plan-middle" />
          <use href="#plan-slab" y="-30" className="plan-top" />
        </svg>
        <strong>{name}</strong>
        <span>
          {count === null
            ? "Reading IFC…"
            : `Building geometry · ${count.toLocaleString()} objects`}
        </span>
      </div>
    </div>
  );
}

const decodeExamples = S.decodeUnknownSync(S.Array(S.String));

function App() {
  const input = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<{ file: Source }>({ file: null });
  const [recent, setRecent] = useState<File[]>([]);
  const [examples, setExamples] = useState<readonly string[]>([]);
  useLayoutEffect(() => {
    const controller = new AbortController();
    async function loadExamples() {
      const response = await fetch("/api/models", { signal: controller.signal });
      if (response.ok && response.headers.get("content-type")?.includes("application/json"))
        setExamples(decodeExamples(await response.json()));
    }
    void loadExamples().catch((error) => {
      if (!controller.signal.aborted) console.warn("Local examples unavailable", error);
    });
    return () => controller.abort();
  }, []);
  const [result, setResult] = useState<DrawingResult | null>(null);
  const [objectCount, setObjectCount] = useState<number | null>(null);
  const name =
    typeof source.file === "string"
      ? `${projectName(source.file)} · ${discipline(source.file)}`
      : (source.file?.name ?? "Building-Architecture.ifc");
  function open(file: Source) {
    if (file instanceof File)
      setRecent((previous) => [file, ...previous.filter((item) => item !== file)].slice(0, 5));
    setResult(null);
    setObjectCount(null);
    setSource({ file });
  }
  useLayoutEffect(() => {
    const worker = new Worker(new URL("../model/drawing.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }: MessageEvent<DrawingMessage>) => {
      if ("objectCount" in data) {
        setObjectCount(data.objectCount);
        return;
      }
      if ("drawing" in data && data.drawing.pending.length) {
        setResult(data);
        return;
      }
      worker.terminate();
      if (!("rest" in data)) setResult(data);
      else
        setResult((shown) =>
          shown && "drawing" in shown
            ? { drawing: completeDrawing(shown.drawing, data.rest) }
            : shown,
        );
    };
    worker.onerror = () => {
      setResult({ error: "The model reader stopped. Reload or try another IFC4 file." });
      worker.terminate();
    };
    worker.postMessage(source.file);
    return () => {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    };
  }, [source]);
  return (
    <>
      <header>
        <strong>
          <span className="strata-mark" aria-hidden="true">
            <span />
          </span>
          Strata
        </strong>
        <label className="model-switcher">
          <span className="filename">{name}</span>
          <ChevronDown />
          <select
            aria-label="Switch model"
            value={source.file instanceof File ? "0" : (source.file ?? "")}
            onChange={(event) => {
              const value = event.currentTarget.value;
              open(value === "" ? null : (recent[Number(value)] ?? value));
            }}
          >
            <option value="">Building-Architecture.ifc</option>
            {recent.length > 0 && (
              <optgroup label="Recent files">
                {recent.map((file, index) => (
                  <option key={index} value={index}>
                    {file.name}
                  </option>
                ))}
              </optgroup>
            )}
            {Object.entries(Object.groupBy(examples, projectName)).map(([project, paths]) => (
              <optgroup label={project} key={project}>
                {paths?.map((path) => (
                  <option key={path} value={path}>
                    {discipline(path)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <input
          hidden
          type="file"
          accept=".ifc"
          ref={input}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) open(file);
            e.target.value = "";
          }}
        />
        <button onClick={() => input.current?.click()}>
          <FolderOpen />
          Open IFC
        </button>
      </header>
      <main onScrollCapture={showScrollbar}>
        {!result ? (
          <ModelLoading name={name} count={objectCount} />
        ) : "error" in result ? (
          <div role="alert">
            {result.error}
            <button onClick={() => open(null)}>Open sample</button>
          </div>
        ) : (
          <Workspace drawing={result.drawing} openFile={() => input.current?.click()} />
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
