import type { IfcModel } from "../model/reader";
import { areaOf, compareStoreys, isRoomQuery, storeyName, type Comparison } from "../model/query";
import type { Intent } from "../model/contract";
import { dispatch, initialView } from "./dispatch";
import { askChat, type ChatRequest, type ChatReply } from "./chat";
import { redactSharedText } from "./redaction";

type Claim = NonNullable<ChatReply["claim"]>;
type Read =
  | { kind: "list"; comparison: Comparison }
  | { kind: "inspect"; id: number; area: number | null; type: string; method: string | undefined };
export type Finding = { provider?: string } & (
  | { kind: "refuse" | "unsupported"; reads: number }
  | { kind: "choices"; ids: number[]; reads: number }
  | {
      kind: "inspect" | "area";
      ids: number[];
      value: number | null;
      reads: number;
      method: string | undefined;
    }
  | {
      kind: "count" | "total" | "leaders";
      ids: number[];
      unknown: number[];
      leaders: number[];
      value: number | null;
      missing: number;
      criteria: Comparison["report"]["criteria"];
      reads: number;
      reasons: Map<number, string>;
    }
);

function read(
  model: IfcModel,
  selected: number | null,
  intent: Intent,
): Read | { kind: "choices"; ids: number[] } | undefined {
  if (intent.action === "list") {
    const comparison = compareStoreys(model, intent.criteria ?? {});
    if (comparison.report.issue) return;
    return { kind: "list", comparison };
  }
  if (intent.action !== "inspect") return;
  const outcome = dispatch(model, { ...initialView(), selected }, intent);
  if (outcome.kind === "choices") return outcome;
  if (outcome.kind !== "display" || outcome.view.selected === null) return;
  const id = outcome.view.selected;
  const method = intent.criteria?.method;
  return {
    kind: "inspect",
    id,
    type: model.objects.get(id)!.ifcClass,
    method,
    area: areaOf(model, id, method),
  };
}

// Share only bounded summaries. All occurrence sets and ranking decisions stay in the browser.
function summary(model: IfcModel, result: Read, index: number) {
  const position = index + 1;
  if (result.kind === "inspect")
    return {
      read: position,
      action: "inspect",
      id: result.id,
      area: result.area,
      type: result.type,
    };
  const { levels, leaders, report } = result.comparison;
  return {
    read: position,
    action: "list",
    count: report.ids.length,
    netAreaM2: report.total,
    missing: report.missing,
    unassessed: report.unknown.length,
    leaders: leaders.slice(0, 12),
    levelCount: levels.length,
    levels: levels.slice(0, 12).map((level) => ({
      storeyId: level.storeyId,
      name: redactSharedText(storeyName(model, level.storeyId)).slice(0, 48),
      count: level.matches,
      netAreaM2: level.total,
      missing: level.missing,
      unassessed: level.unassessed.length,
    })),
  };
}

function bind(results: Read[], claim: Claim): Finding {
  const reads = results.length;
  const invalid = { kind: "unsupported", reads } as const;
  const result = results[claim.read - 1];
  const { metric: kind, storeyId } = claim;
  if (!result) return invalid;
  if (result.kind === "inspect") {
    if (storeyId !== undefined || (kind !== "inspect" && kind !== "area")) return invalid;
    if (kind === "area" && result.type !== "IfcSpace") return invalid;
    return { kind, ids: [result.id], value: result.area, method: result.method, reads };
  }
  if (kind === "area" || kind === "inspect") return invalid;
  const { report, levels, leaders } = result.comparison;
  if (kind !== "count" && !isRoomQuery(report.criteria)) return invalid;
  const level = storeyId === undefined ? undefined : levels.find((l) => l.storeyId === storeyId);
  if (storeyId !== undefined && (!level || kind === "leaders")) return invalid;
  const { ids, total, missing } = level ?? report;
  const unknown = level ? level.unassessed.map((u) => u.id) : report.unknown;
  const criteria = level ? { ...report.criteria, storey: `#${storeyId}` } : report.criteria;
  let value = kind === "count" ? ids.length : total;
  if (kind === "leaders") value = levels.find((l) => l.storeyId === leaders[0])?.total ?? null;
  const reasons = new Map<number, string>();
  for (const l of level ? [level] : levels)
    for (const u of l.unassessed) reasons.set(u.id, u.reason);
  return {
    kind,
    ids,
    unknown,
    reasons,
    criteria,
    value,
    leaders: kind === "leaders" ? leaders : [],
    missing,
    reads,
  };
}

export async function investigate(
  model: IfcModel,
  selected: number | null,
  draft: ChatRequest,
  signal: AbortSignal,
  progress: (reads: number) => void,
  ask = askChat,
): Promise<Finding> {
  const results: Read[] = [];
  for (let reads = 0; reads <= 3; reads++) {
    signal.throwIfAborted();
    const request: ChatRequest =
      reads === 0
        ? { ...draft, investigation: 0 }
        : {
            prompt: draft.prompt,
            history: [],
            investigation: reads,
            context: JSON.stringify(results.map((r, i) => summary(model, r, i))),
          };
    if (request.context.length > 8000) return { kind: "unsupported", reads };
    const reply = await ask(request, signal);
    signal.throwIfAborted();
    if (reply.claim)
      return { ...bind(results, reply.claim), ...(reply.model ? { provider: reply.model } : {}) };
    if (!reply.intent) return { kind: "refuse", reads };
    if (reads === 3) break;
    const result = read(model, selected, reply.intent);
    if (!result) return { kind: "unsupported", reads };
    if (result.kind === "choices") return { kind: "choices", ids: result.ids, reads: reads + 1 };
    results.push(result);
    progress(results.length);
  }
  return { kind: "unsupported", reads: results.length };
}
