import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  Box,
  ChevronRight,
  History,
  Info,
  Layers,
  Square,
  SquarePen,
  X,
} from "lucide-react";
import { askChat, chatText, type ChatRequest } from "../assistant/chat";
import { redactSharedText, sharedJson } from "../assistant/redaction";
import type { Criteria, Intent } from "../model/contract";
import type { IfcModel } from "../model/reader";
import { areaOf } from "../model/query";
import { criteriaText } from "./Find";
import { areaText, label } from "./record-format";
import { Attachments } from "./Attachments";
import { Reply } from "./Reply";
import { investigate, type Finding } from "../assistant/investigation";
import { FindingCard, findingText } from "./Finding";
import { InvestigateConsent, SharePreview } from "./ShareDialogs";
import "./assistant.css";

export interface ActionResult {
  message: string;
  element?: number;
  preview?: { criteria: Criteria; ids: number[]; total: number | null; partial: boolean };
}
interface Turn {
  question: string;
  answer: string;
  image: string | null;
  result?: ActionResult | undefined;
  finding?: Finding;
}
interface Props {
  model: IfcModel;
  selected: number | null;
  active: boolean;
  pending: RefObject<AbortController | null>;
  context: (prompt: string) => string;
  results: readonly number[];
  capture: () => Promise<Blob>;
  run: (intent: Intent, fromChat?: boolean) => ActionResult;
  inspect: () => void;
  clear: () => void;
  clearNotice: () => void;
  feedback: ReactNode;
}

function Preview({
  model,
  preview,
  run,
}: Pick<Props, "model" | "run"> & { preview: NonNullable<ActionResult["preview"]> }) {
  const { ids, total, partial, criteria } = preview;
  return (
    <div className="answer-model">
      <small>{criteriaText(model, criteria)}</small>
      {total !== null && (
        <p>
          {areaText(total)} {partial ? "known subtotal" : "net floor area"}
        </p>
      )}
      {ids.map((id) => (
        <button key={id} onClick={() => run({ action: "inspect", id })}>
          <Box />
          <span>{label(model, id)}</span>
          <code>#{id}</code>
        </button>
      ))}
      <button className="open-report" onClick={() => run({ action: "list", criteria })}>
        View results <ChevronRight />
      </button>
    </div>
  );
}

function earlier(turn: Turn) {
  const { question, answer, result } = turn;
  const evidence = result
    ? [redactSharedText(result.message), sharedJson(result.preview)].join(" ")
    : "";
  const text = [evidence, redactSharedText(answer)].filter(Boolean).join("\n");
  return { question, answer: text.slice(0, 2000) };
}

export function Assistant({
  model,
  selected,
  active,
  pending,
  context,
  results,
  capture,
  run,
  inspect,
  clear,
  clearNotice,
  feedback,
}: Props) {
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const progress = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);
  const privacy = useRef<HTMLDialogElement>(null);
  const consent = useRef<HTMLDialogElement>(null);
  const [investigating, setInvestigating] = useState(false);
  const [reads, setReads] = useState<number | null>(null);
  const [history, setHistory] = useState<Turn[]>([]);
  const [archives, setArchives] = useState<Turn[][]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [question, setQuestion] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [review, setReview] = useState<ChatRequest | null>(null);
  const [threadKey, setThreadKey] = useState(0);
  const examples =
    selected !== null
      ? ["What is this?", "What do we know about its size?", "Show me the rest of this storey."]
      : [
          "What am I looking at?",
          "Which spaces are in this model?",
          "What information is missing?",
        ];
  useLayoutEffect(() => {
    const node = log.current;
    if (active && node)
      node.scrollTop = history.length || working || feedback || error ? node.scrollHeight : 0;
  }, [active, history, working, error, feedback]);
  useLayoutEffect(() => {
    if (working) progress.current?.focus({ preventScroll: true });
    else if (restoreFocus.current) input.current?.focus({ preventScroll: true });
    restoreFocus.current = false;
  }, [working]);
  function switchThread(next: Turn[]) {
    pending.current?.abort();
    if (history.length)
      setArchives([history, ...archives.filter((thread) => thread !== next)].slice(0, 12));
    else setArchives(archives.filter((thread) => thread !== next));
    // Unmount the image job even when both drafts have no finished attachment.
    setThreadKey((id) => id + 1);
    setHistory(next);
    setInvestigating(false);
    setQuestion("");
    setImage(null);
    setError("");
    clearNotice();
    setShowHistory(false);
    input.current?.focus();
  }
  const prompt = question.trim() || (image ? "What can you tell me about this image?" : "");
  const ready = !!prompt && !working;
  function draft() {
    return {
      prompt,
      history: history.slice(-6).map(earlier),
      context: context(prompt),
      ...(image ? { image } : {}),
    };
  }
  async function send() {
    if (!ready || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setWorking(true);
    setInvestigating(false);
    setReads(investigating ? 0 : null);
    setError("");
    clearNotice();
    setShowHistory(false);
    try {
      // A static localhost preview can serve the app without the Codex plugin.
      const capability = await fetch("/api/chat/ready", {
        method: "HEAD",
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        mode: "same-origin",
        referrerPolicy: "no-referrer",
        signal: controller.signal,
      });
      if (capability.status !== 204 || capability.headers.get("X-Strata-Chat") !== "1")
        throw new Error(
          "Chat requires the local Strata server. Start it with mise exec -- bun run dev.",
        );
      let turn: Turn;
      if (investigating) {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(180000)]);
        const finding = await investigate(model, selected, draft(), signal, setReads);
        signal.throwIfAborted();
        turn = { question: prompt, answer: findingText(model, finding), image, finding };
      } else {
        const reply = await askChat(draft(), controller.signal);
        if (controller.signal.aborted) return;
        const result = reply.intent ? run(reply.intent, true) : undefined;
        turn = { question: prompt, answer: reply.answer, image, result };
      }
      setHistory((turns) => [...turns, turn]);
      setQuestion("");
      setImage(null);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error ? cause.message : "ChatGPT is unavailable. Please try again.",
        );
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        // Leave focus alone if the user has moved back to the viewer.
        restoreFocus.current = !!progress.current?.contains(document.activeElement);
        setWorking(false);
        setReads(null);
      }
    }
  }
  const area = selected === null ? null : areaOf(model, selected);
  function inspectReference(id: number) {
    run({ action: "inspect", id });
  }
  return (
    <section className="ask" aria-label="Strata assistant" hidden={!active}>
      <div className="chat-bar">
        <h2>Ask Strata</h2>
        <button
          title="Conversation history"
          aria-label="Conversation history"
          aria-expanded={showHistory}
          onClick={() => setShowHistory(!showHistory)}
        >
          <History />
        </button>
        <button title="New chat" aria-label="New chat" onClick={() => switchThread([])}>
          <SquarePen />
        </button>
      </div>
      {showHistory && (
        <div className="thread-list">
          <small>Conversations in this file</small>
          {history.length > 0 && (
            <button onClick={() => setShowHistory(false)}>{history[0]!.question}</button>
          )}
          {archives.map((thread, i) => (
            <button key={i} onClick={() => switchThread(thread)}>
              {thread[0]!.question}
            </button>
          ))}
          {!history.length && !archives.length && <p>No messages yet.</p>}
        </div>
      )}
      <div ref={log} className="history" role="log" aria-label="Conversation" aria-live="polite">
        {!history.length && !working && !error && (
          <div className="welcome">
            <span className="strata-mark" aria-hidden="true">
              <span />
            </span>
            <h2>What would you like to know?</h2>
            <div className="prompts">
              {examples.map((text) => (
                <button
                  type="button"
                  key={text}
                  onClick={() => {
                    setQuestion(text);
                    input.current?.focus();
                  }}
                >
                  {text}
                  <ArrowUpRight />
                </button>
              ))}
            </div>
          </div>
        )}
        {history.map(({ question: asked, image: attachment, answer, result, finding }, index) => {
          const element = result?.element;
          return (
            <article key={index}>
              {attachment && (
                <img className="sent-image" src={attachment} alt="Attached screenshot" />
              )}
              <p className="question">{asked}</p>
              <div className="speaker">
                <Layers />
                Strata
              </div>
              {finding ? (
                <FindingCard model={model} run={run} finding={finding} />
              ) : (
                <Reply text={answer} model={model} inspect={inspectReference} />
              )}
              {result && element !== undefined ? (
                <button className="element-link" onClick={() => inspectReference(element)}>
                  <Box />
                  <span>{result.message}</span>
                  <ChevronRight />
                </button>
              ) : (
                result && <p className="action-outcome">{result.message}</p>
              )}
              {result?.preview && <Preview preview={result.preview} model={model} run={run} />}
            </article>
          );
        })}
        {working && (
          <article>
            {image && <img className="sent-image" src={image} alt="Attached screenshot" />}
            <p className="question">{prompt}</p>
          </article>
        )}
        {error && (
          <p className="chat-error" role="alert">
            {error}
          </p>
        )}
        {feedback}
      </div>
      <form
        className="composer"
        data-working={working}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {working && (
          <div className="thinking" ref={progress} tabIndex={-1}>
            <span className="strata-mark" aria-hidden="true">
              <span />
            </span>
            <span role="status">
              {reads === null
                ? "Thinking…"
                : reads === 0
                  ? "Planning lookup…"
                  : `Checking evidence · ${reads} ${reads === 1 ? "lookup" : "lookups"}`}
            </span>
            <button
              className="stop"
              type="button"
              aria-label="Cancel"
              title="Stop response"
              onClick={(event) => {
                event.preventDefault();
                pending.current?.abort();
              }}
            >
              <Square fill="currentColor" />
            </button>
          </div>
        )}
        <div hidden={working}>
          {selected !== null && (
            <section aria-label="Question context" className="ask-context">
              <button type="button" onClick={inspect} title="Reveal in Find">
                <Box />
                <span>{label(model, selected)}</span>
                <code>#{selected}</code>
                {area !== null && areaText(area)}
              </button>
              <button type="button" aria-label="Remove selection from question" onClick={clear}>
                <X />
              </button>
            </section>
          )}
          <textarea
            aria-label="Question"
            ref={input}
            value={question}
            rows={2}
            maxLength={2000}
            placeholder={image ? "Ask about this image…" : "Ask about the model…"}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <div className="composer-tools">
            <Attachments
              key={threadKey}
              image={image}
              onChange={setImage}
              capture={capture}
              disabled={working}
            />
            <button
              className="provider"
              type="button"
              aria-label="What ChatGPT receives"
              title="What ChatGPT receives"
              aria-haspopup="dialog"
              onClick={() => {
                setReview(chatText(draft()));
                privacy.current?.showModal();
              }}
            >
              ChatGPT
              <Info />
            </button>
            <button
              type="button"
              className="investigate"
              aria-pressed={investigating}
              onClick={() =>
                investigating ? setInvestigating(false) : consent.current?.showModal()
              }
            >
              Investigate
            </button>
            <button
              className="submit"
              aria-label="Send to ChatGPT"
              title="Send to ChatGPT (Enter)"
              disabled={!ready}
            >
              <ArrowUp />
            </button>
          </div>
        </div>
      </form>
      <InvestigateConsent dialog={consent} allow={() => setInvestigating(true)} />
      <SharePreview
        dialog={privacy}
        review={review}
        close={() => setReview(null)}
        model={model}
        selected={selected}
        results={results}
        image={image}
        question={question}
      />
    </section>
  );
}
