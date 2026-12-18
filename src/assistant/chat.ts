import * as S from "effect/Schema";
import type { Intent } from "../model/contract";
import { parseIntent } from "./intent.ts";
import { redactSharedText, sharedJson } from "./redaction.ts";

// An Investigate turn completes at most three reads before its final claim.
const maxReads = 3;
export const modelSlug = /^[a-zA-Z0-9._-]{1,100}$/;
const message = S.String.check(S.isMaxLength(2000), S.isPattern(/\S/));
const requestSchema = S.Struct({
  prompt: message,
  history: S.mutable(S.Array(S.Struct({ question: message, answer: message }))).check(
    S.isMaxLength(6),
  ),
  context: S.String.check(S.isMaxLength(8000)),
  image: S.optionalKey(
    S.String.check(
      S.isMaxLength(1_500_000),
      S.isPattern(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/),
    ),
  ),
  // Opt-in Investigate turn: the number of reads the browser has completed so far.
  investigation: S.optionalKey(S.Int),
});
export type ChatRequest = typeof requestSchema.Type;
const decodeRequest = S.decodeUnknownSync(requestSchema);

const counts = { count: S.Int, netAreaM2: S.NullOr(S.Finite), missing: S.Int, unassessed: S.Int };
const level = S.Struct({
  ...counts,
  storeyId: S.NullOr(S.Int),
  name: S.String.check(S.isMaxLength(48)),
});
const decodeSummaries = S.decodeUnknownSync(
  S.Array(
    S.Union([
      S.Struct({
        read: S.Int,
        action: S.Literal("list"),
        ...counts,
        leaders: S.Array(S.Int).check(S.isMaxLength(12)),
        levelCount: S.Int,
        levels: S.Array(level).check(S.isMaxLength(12)),
      }),
      S.Struct({
        read: S.Int,
        action: S.Literal("inspect"),
        id: S.Int,
        area: S.NullOr(S.Finite),
        type: S.String.check(S.isPattern(/^Ifc[A-Za-z0-9]+$/i)),
      }),
    ]),
  ),
);

// After a read, the context holds only this turn's summaries. History and the attachment are never resent.
export function decodeChatRequest(
  input: unknown,
  options?: Parameters<typeof decodeRequest>[1],
): ChatRequest {
  const request = decodeRequest(input, options);
  const reads = request.investigation;
  if (reads === undefined || reads === 0) return request;
  const invalid = new Error("Invalid Investigate turn.");
  if (reads < 0 || reads > maxReads || request.history.length || request.image !== undefined)
    throw invalid;
  const summaries = decodeSummaries(JSON.parse(request.context), { onExcessProperty: "error" });
  if (summaries.length !== reads || summaries.some((r, i) => r.read !== i + 1)) throw invalid;
  return request;
}

export function chatText({ prompt, context, history, investigation }: ChatRequest) {
  return {
    prompt: redactSharedText(prompt),
    context: investigation ? sharedJson(JSON.parse(context)) : redactSharedText(context),
    history: history.map(({ question, answer }) => ({
      question: redactSharedText(question),
      answer: redactSharedText(answer),
    })),
  };
}

export type ChatReply = {
  answer: string;
  intent?: Intent;
  model?: string;
  claim?: {
    read: number;
    metric: "count" | "total" | "leaders" | "inspect" | "area";
    storeyId?: number;
  };
};
const decodeReply = S.decodeUnknownSync(
  S.Struct({ answer: message, intent: S.optionalKey(S.Unknown) }),
  { onExcessProperty: "error" },
);
const decodeInvestigation = S.decodeUnknownSync(
  S.Struct({
    answer: message,
    model: S.String.check(S.isPattern(modelSlug)),
    intent: S.optionalKey(S.Unknown),
    claim: S.optionalKey(
      S.Struct({
        read: S.Int,
        metric: S.Literals(["count", "total", "leaders", "inspect", "area"]),
        storeyId: S.optionalKey(S.Int),
      }),
    ),
  }),
  { onExcessProperty: "error" },
);

// Investigate replies carry one read, one claim on a completed read, or neither to abstain.
// The browser ignores their prose and takes values from its own read results.
function parseInvestigation(value: unknown, reads: number): ChatReply {
  const reply = decodeInvestigation(value);
  const { model, claim } = reply;
  const answer = reply.answer.trim();
  const invalid = new Error("Unsupported Investigate reply.");
  if ("intent" in reply) {
    if (claim || reads >= maxReads) throw invalid;
    const intent = parseIntent(reply.intent);
    if (intent.action !== "list" && intent.action !== "inspect") throw invalid;
    return { answer, model, intent };
  }
  if (!claim) return { answer, model };
  const { read, metric, storeyId } = claim;
  if (read < 1 || read > reads) throw invalid;
  if (storeyId === undefined) return { answer, model, claim: { read, metric } };
  if (storeyId <= 0 || (metric !== "count" && metric !== "total")) throw invalid;
  return { answer, model, claim: { read, metric, storeyId } };
}

export function parseChatReply(value: unknown, investigation?: number): ChatReply {
  if (investigation !== undefined) return parseInvestigation(value, investigation);
  const reply = decodeReply(value);
  const answer = reply.answer.trim();
  return "intent" in reply ? { answer, intent: parseIntent(reply.intent) } : { answer };
}

export async function askChat(request: ChatRequest, signal: AbortSignal): Promise<ChatReply> {
  signal.throwIfAborted();
  if (
    typeof location !== "undefined" &&
    (location.protocol !== "http:" ||
      !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname))
  )
    throw new Error("Chat requires the local Strata server.");

  const unavailable = new Error(
    "Chat unavailable. Codex couldn't complete this request. Your draft is still here.",
  );
  let response: Response;
  try {
    const decoded = decodeChatRequest(request);
    response = await fetch("/api/chat", {
      method: "POST",
      mode: "same-origin",
      credentials: "omit",
      referrerPolicy: "strict-origin",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        "X-Strata-Consent": "yes",
      },
      body: JSON.stringify({
        ...chatText(decoded),
        image: decoded.image,
        investigation: decoded.investigation,
      }),
      signal,
    });
    signal.throwIfAborted();
    if (response.ok) {
      const result: unknown = await response.json();
      signal.throwIfAborted();
      return parseChatReply(result, decoded.investigation);
    }
  } catch {
    signal.throwIfAborted();
    throw unavailable;
  }
  switch (response.status) {
    case 400:
    case 413:
      throw new Error("Use a shorter question (up to 2,000 characters) or a smaller screenshot.");
    case 401:
      throw new Error("Run codex login and sign in with ChatGPT, not an API key.");
    case 409:
      throw new Error("Chat needs a clean Codex setup without a ~/.codex/.env file.");
    case 422:
      throw new Error(
        "Codex found no ChatGPT model that supports both text and images. Check the models available to your account.",
      );
    case 429:
      throw new Error("Chat is busy. Try again shortly.");
    case 504:
      throw new Error("Chat timed out. Try again.");
    default:
      throw unavailable;
  }
}
