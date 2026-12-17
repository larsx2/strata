import { deepStrictEqual, AssertionError } from "node:assert";
import { cases, type Result } from "./cases";

const ascending = (a: number, b: number) => a - b;

function canonical(result: Result) {
  switch (result.kind) {
    case "report":
      return {
        ...result,
        rows: result.rows.toSorted((a, b) => a.id - b.id),
        groups: result.groups.toSorted((a, b) => (a.storeyId ?? -1) - (b.storeyId ?? -1)),
        unknown: result.unknown.toSorted(ascending),
        excluded: result.excluded.toSorted(ascending),
      };
    case "display":
      return {
        ...result,
        ids: result.ids.toSorted(ascending),
        highlighted: result.highlighted.toSorted(ascending),
        isolated: result.isolated?.toSorted(ascending) ?? null,
      };
    case "choices":
      return { ...result, ids: result.ids.toSorted(ascending) };
    default:
      return result;
  }
}

export default function score(output: Result, { vars }: { vars: { id: string } }) {
  const example = cases[vars.id];
  if (!example) throw new Error("No independent answer key");
  const actual = canonical(output);
  const expected = canonical(example.expected);
  try {
    // Nordic decimal quantities cross two parsers and sums may differ by a few ulps.
    // Never round the selection threshold, IDs, counts, or missing values.
    if (example.fixture === "nordic" && actual.kind === "report" && expected.kind === "report") {
      const close = (value: number | null, key?: number | null) =>
        value != null && key != null && Math.abs(value - key) < 1e-10 ? key : value;
      actual.total = close(actual.total, expected.total);
      actual.rows = actual.rows.map((row, i) => ({
        ...row,
        area: close(row.area, expected.rows[i]?.area),
      }));
      actual.groups = actual.groups.map((group, i) => ({
        ...group,
        total: close(group.total, expected.groups[i]?.total),
      }));
    }
    deepStrictEqual(actual, expected);
    return { pass: true, score: 1, reason: "Matches the independent key" };
  } catch (error) {
    if (!(error instanceof AssertionError)) throw error;
    return { pass: false, score: 0, reason: error.message };
  }
}
