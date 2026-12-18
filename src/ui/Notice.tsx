import type { Outcome } from "../assistant/dispatch";
import type { Intent } from "../model/contract";
import type { IfcModel } from "../model/reader";
import { storeyName } from "../model/query";
import { label } from "./record-format";

export function Notice({
  notice,
  model,
  run,
}: {
  notice: Outcome;
  model: IfcModel;
  run: (intent: Intent) => void;
}) {
  return (
    <div className="notice" aria-live="polite">
      {notice.message}
      {notice.kind === "choices" &&
        notice.ids.map((id) => (
          <button
            key={id}
            onClick={() =>
              run({
                action: notice.action,
                id,
                ...(notice.property ? { property: notice.property } : {}),
              })
            }
          >
            {label(model, id)} · {storeyName(model, model.storeys.get(id))} #{id}
          </button>
        ))}
      {notice.kind === "confirm" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const name = new FormData(e.currentTarget).get("proxy");
            if (typeof name === "string" && name.trim())
              run({ action: "list", criteria: { ...notice.criteria, name: name.trim() } });
          }}
        >
          <label>
            Name contains
            <input name="proxy" required defaultValue={notice.criteria.name} />
          </label>
          <button>Confirm name search</button>
        </form>
      )}
    </div>
  );
}
