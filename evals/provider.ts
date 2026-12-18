import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { dispatch, initialView } from "../src/assistant/dispatch";
import { localIntent } from "../src/assistant/intent";
import type { Appearance, Intent } from "../src/model/contract";
import { areaOf } from "../src/model/query";
import { readIfc, type IfcModel } from "../src/model/reader";
import { cases, fixtures, type Fixture, type Result } from "./cases";

const root = fileURLToPath(new URL("../", import.meta.url));

// Hash working sources, including uncommitted changes, rather than reporting HEAD.
function revisions() {
  const app = createHash("sha256").update(readFileSync(join(root, "bun.lock")));
  const src = join(root, "src");
  const files = readdirSync(src, { recursive: true, encoding: "utf8" });
  for (const file of files.toSorted((a, b) => a.localeCompare(b, "en"))) {
    if (/\.(tsx?|css)$/.test(file)) app.update(file).update(readFileSync(join(src, file)));
  }
  return {
    applicationRevision: app.digest("hex"),
    promptRevision: createHash("sha256")
      .update(readFileSync(join(src, "assistant/intent.ts")))
      .digest("hex"),
  };
}

export async function loadFixture(name: Fixture) {
  const { file, sha256: expected } = fixtures[name];
  const bytes = await readFile(join(root, "fixtures", file));
  if (createHash("sha256").update(bytes).digest("hex") !== expected) {
    throw new Error(`Unexpected ${name} fixture digest`);
  }
  return readIfc(bytes);
}

export function observe(model: IfcModel, view: Appearance, intent: Intent): Result {
  const outcome = dispatch(model, view, intent);
  const { action } = intent;
  switch (outcome.kind) {
    case "report": {
      const { ids, issue, ...report } = outcome.report;
      const rows = ids.map((id) => ({
        id,
        storeyId: model.storeys.get(id) ?? null,
        area: areaOf(model, id),
      }));
      return { kind: "report", ...report, rows, issue: Boolean(issue) };
    }
    case "display": {
      const { selected, isolated, highlighted, separated } = outcome.view;
      return {
        kind: "display",
        action,
        ids: outcome.ids,
        selected,
        camera: outcome.camera ?? null,
        isolated: isolated && [...isolated],
        highlighted: [...highlighted],
        separated,
        ...(action === "inspect" && selected !== null
          ? { inspection: { property: intent.property ?? null, area: areaOf(model, selected) } }
          : {}),
      };
    }
    case "choices":
      return { kind: "choices", action, ids: outcome.ids };
    case "confirm":
      return { kind: "confirm", criteria: { ifcClass: "IfcSpace", ...outcome.criteria } };
    case "message":
      return { kind: "message", intent };
  }
}

export default class StrataProvider {
  private readonly models: Partial<Record<Fixture, Promise<IfcModel>>> = {};
  private readonly revision = revisions();

  id() {
    return "strata:offline";
  }

  async callApi(prompt: string, { vars }: { vars: { id: string } }) {
    if (
      process.env.PROMPTFOO_DISABLE_SHARING !== "true" ||
      process.env.PROMPTFOO_DISABLE_TELEMETRY !== "1"
    ) {
      return { error: "Use evals/promptfoo.sh to disable sharing and telemetry." };
    }
    const example = cases[vars.id];
    if (!example || example.question !== prompt) return { error: "Unlisted question" };
    const { fixture, selected } = example;
    const model = await (this.models[fixture] ??= loadFixture(fixture));
    const view = { ...initialView(), selected: selected ?? null };
    const metadata = {
      ...this.revision,
      fixture,
      sha256: fixtures[fixture].sha256,
      provider: this.id(),
      model: "local command grammar",
    };
    const intent = localIntent(prompt);
    return { output: intent ? observe(model, view, intent) : { kind: "refused" }, metadata };
  }
}
