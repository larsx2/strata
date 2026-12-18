import { expect, test, vi } from "vite-plus/test";
import { initialView } from "../src/assistant/dispatch";
import type { Intent } from "../src/model/contract";
import config from "./promptfooconfig";
import StrataProvider, { loadFixture, observe } from "./provider";
import score from "./score";

function context(id: string) {
  const row = config.tests.find((entry) => entry.vars.id === id);
  if (!row) throw new Error(`Missing Promptfoo case ${id}`);
  return row;
}

test("only the reviewed question is accepted for a configured fixture", async ({
  onTestFinished,
}) => {
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  vi.stubEnv("PROMPTFOO_DISABLE_SHARING", "true");
  vi.stubEnv("PROMPTFOO_DISABLE_TELEMETRY", "1");
  const provider = new StrataProvider();
  const ground = context("ground");
  const rejected = await provider.callApi(context("edit").vars.question, ground);
  expect(rejected).toEqual({ error: "Unlisted question" });
  const accepted = await provider.callApi(ground.vars.question, ground);
  expect(accepted.output?.kind).toBe("report");
});

test("the house key accepts reordered matches but rejects an unscoped query and a substituted ID", async () => {
  const house = await loadFixture("house");
  const intent = {
    action: "list",
    criteria: { ifcClass: "IfcSpace", storey: "ground floor" },
  } as const;
  const actual = observe(house, initialView(), intent);
  if (actual.kind !== "report") throw new Error("Expected the house report");
  const proxy = observe(house, initialView(), { action: "list", criteria: { use: "Meeting" } });
  expect(score(proxy, context("confirm")).pass).toBe(true);
  expect(score(actual, context("confirm")).pass).toBe(false);
  actual.rows.reverse();
  expect(score(actual, context("ground")).pass).toBe(true);
  expect(score(observe(house, initialView(), { action: "list" }), context("ground")).pass).toBe(
    false,
  );
  actual.rows[0]!.id = 116;
  expect(score(actual, context("ground")).pass).toBe(false);
});

test("meeting criteria, omissions, strict threshold and storey subtotals all matter", async () => {
  const office = await loadFixture("controlled");
  const intent: Intent = { action: "list", criteria: { use: "Meeting", minArea: 20 } };
  const result = observe(office, initialView(), intent);
  if (result.kind !== "report") throw new Error("Expected a room report");
  const strict = context("strict");
  expect(score(result, strict).pass).toBe(true);
  expect(score({ ...result, unknown: [] }, strict).pass).toBe(false);
  expect(score({ ...result, excluded: [101] }, strict).pass).toBe(false);
  expect(score({ ...result, total: 0 }, strict).pass).toBe(false);
  expect(
    score(observe(office, initialView(), { action: "list", criteria: { minArea: 20 } }), strict)
      .pass,
  ).toBe(false);
  const all = observe(office, initialView(), {
    action: "list",
    criteria: { use: "Meeting", group: true },
  });
  if (all.kind !== "report") throw new Error("Expected a grouped report");
  expect(score(all, context("totals")).pass).toBe(true);
  all.groups[0]!.total = 21;
  expect(score(all, context("totals")).pass).toBe(false);
});

test("a focus request must clarify duplicate names, not move to a plausible match", async () => {
  const office = await loadFixture("controlled");
  const view = initialView();
  const selected = { ...view, selected: 103 };
  const inspection = observe(office, selected, { action: "inspect", property: "NetFloorArea" });
  expect(score(inspection, context("inspect")).pass).toBe(true);
  const ambiguous = context("ambiguous");
  expect(
    score(observe(office, view, { action: "focus", criteria: { name: "Cedar" } }), ambiguous).pass,
  ).toBe(true);
  const focused = observe(office, view, { action: "focus", id: 101 });
  expect(score(focused, ambiguous).pass).toBe(false);
  expect(score(focused, context("edit")).pass).toBe(false);
});
