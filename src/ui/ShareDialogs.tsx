import type { RefObject } from "react";
import { X } from "lucide-react";
import type { ChatRequest } from "../assistant/chat";
import { redactSharedText } from "../assistant/redaction";
import type { IfcModel } from "../model/reader";
import { label } from "./record-format";

type Dialog = RefObject<HTMLDialogElement | null>;

export function InvestigateConsent({ dialog, allow }: { dialog: Dialog; allow: () => void }) {
  return (
    <dialog className="share" ref={dialog} aria-labelledby="investigate-title">
      <h2 id="investigate-title">Investigate this question</h2>
      <p>
        ChatGPT can request up to three local lookups. After the first message, Strata sends your
        question and up to 8,000 characters of results per request: object IDs and classes, floor
        names, counts and areas.
      </p>
      <p>
        Only the first request includes recent chat and any image. Choose Not now for a single
        reply.
      </p>
      <form method="dialog">
        <button>Not now</button>
        <button onClick={allow}>Allow for this question</button>
      </form>
    </dialog>
  );
}

export function SharePreview({
  dialog,
  review,
  close,
  model,
  selected,
  results,
  image,
  question,
}: {
  dialog: Dialog;
  review: ChatRequest | null;
  close: () => void;
  model: IfcModel;
  selected: number | null;
  results: readonly number[];
  image: string | null;
  question: string;
}) {
  return (
    <dialog className="share" ref={dialog} aria-labelledby="share-title" onClose={close}>
      <div className="share-heading">
        <h2 id="share-title">What ChatGPT receives</h2>
        <button aria-label="Close" onClick={() => dialog.current?.close()}>
          <X />
        </button>
      </div>
      <p>Your IFC file stays on this device. Strata uses your OpenAI subscription through Codex.</p>
      {review && (
        <>
          <dl>
            <dt>Model</dt>
            <dd>View, storeys, class counts and objects mentioned in your message</dd>
            <dt>Selection</dt>
            <dd>
              {selected === null ? (
                "None"
              ) : (
                <>
                  {redactSharedText(label(model, selected))} #{selected}
                  <small>Available dimensions, properties and contents</small>
                </>
              )}
            </dd>
            <dt>Results</dt>
            <dd>
              {results.length
                ? results
                    .slice(0, 12)
                    .map((id) => redactSharedText(label(model, id)))
                    .join(", ")
                : "No matches"}
              <small>Filters, totals and up to 12 matches</small>
            </dd>
            <dt>Chat</dt>
            <dd>
              Your message
              {review.history.length > 0 &&
                ` and ${review.history.length} previous ${review.history.length === 1 ? "exchange" : "exchanges"}`}
            </dd>
            <dt>Image</dt>
            <dd>{image ? "One attachment" : "None"}</dd>
          </dl>
          <details>
            <summary>Exact model text</summary>
            <pre>{review.context}</pre>
          </details>
          {(review.history.length > 0 || review.prompt !== question.trim()) && (
            <details>
              <summary>Exact chat text</summary>
              <pre>
                {[
                  ...review.history.flatMap(({ question, answer }) => [question, answer]),
                  review.prompt,
                ].join("\n\n")}
              </pre>
            </details>
          )}
        </>
      )}
    </dialog>
  );
}
