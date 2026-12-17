import type { ReactNode } from "react";
import type { IfcModel } from "../model/reader";
import { label } from "./record-format";

// Model text stays text. Only references resolved against this file become controls.
export function Reply({
  text,
  model,
  inspect,
}: {
  text: string;
  model: IfcModel;
  inspect: (id: number) => void;
}) {
  function references(line: string) {
    return line.split(/(#[1-9]\d*\b)/g).map((part, index) => {
      if (index % 2 === 0) return part;
      const id = Number(part.slice(1));
      if (!model.objects.has(id)) return part;
      return (
        <button
          key={index}
          type="button"
          title={`Inspect ${label(model, id)}`}
          aria-label={`Inspect ${label(model, id)} #${id}`}
          onClick={() => inspect(id)}
        >
          {part}
        </button>
      );
    });
  }
  function inline(line: string) {
    return line
      .split(/\*\*([^*]+)\*\*/g)
      .map((part, index) =>
        index % 2 ? <strong key={index}>{references(part)}</strong> : references(part),
      );
  }
  const blocks: ReactNode[] = [];
  let list: ReactNode[] = [];
  function flushList() {
    if (!list.length) return;
    blocks.push(<ul key={`list-${blocks.length}`}>{list}</ul>);
    list = [];
  }
  for (const [index, raw] of text.split("\n").entries()) {
    const line = raw.trim();
    const bullet = /^[-•*]\s+(.+)$/.exec(line);
    if (bullet) {
      list.push(<li key={index}>{inline(bullet[1]!)}</li>);
    } else {
      flushList();
      if (line) blocks.push(<p key={index}>{inline(line)}</p>);
    }
  }
  flushList();
  return <div className="reply">{blocks}</div>;
}
