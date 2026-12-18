import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vite-plus/test";
import office from "../../fixtures/office/expected.json";
import { query } from "./query";
import { readIfc } from "./reader";

type Link = [child: number, relationship: number, parent: number];

interface Reference {
  sha256: string;
  classes: Record<string, number[]>;
  spatial?: {
    parents: Link[];
    contents: Link[];
    storeys: [number, number | null][];
  };
}

const enabled = process.env.STRATA_REFERENCE === "1";
const manifest: Record<string, Reference> = enabled
  ? JSON.parse(readFileSync("fixtures/reference/.local/manifest.json", "utf8"))
  : {};

describe.runIf(enabled)("IfcOpenShell STEP reference", () => {
  test("covers the core and every pinned IFC-Bench model", () => {
    const files = readFileSync("fixtures/ifc-bench/files.tsv", "utf8")
      .trim()
      .split("\n")
      .map((line) => line.slice(0, line.indexOf("\t")))
      .filter((file) => file.endsWith(".ifc"));
    expect(Object.keys(manifest).toSorted()).toEqual(
      [
        "models/Building-Architecture.ifc",
        "controlled/office.ifc",
        `office/${office.file}`,
        ...files.map((file) => `ifc-bench/models/${file}`),
      ].toSorted(),
    );
  });

  for (const [file, reference] of Object.entries(manifest)) {
    test(
      file,
      async () => {
        const bytes = readFileSync(`fixtures/${file}`);
        expect(createHash("sha256").update(bytes).digest("hex")).toBe(reference.sha256);
        const model = await readIfc(bytes);
        for (const [ifcClass, ids] of Object.entries(reference.classes)) {
          expect(
            query(model, { ifcClass }).ids.toSorted((a, b) => a - b),
            ifcClass,
          ).toEqual(ids);
        }
        const spatial = reference.spatial;
        if (!spatial) return;
        const parents = Array.from(model.parents, ([child, parent]): Link => [
          child,
          parent.relationshipId,
          parent.id,
        ]);
        const contents = Array.from(model.contents).flatMap(([space, items]) =>
          items.map((item): Link => [item.id, item.relationshipId, space]),
        );
        expect(parents.toSorted(([a], [b]) => a - b)).toEqual(spatial.parents);
        expect(contents.toSorted(([a, r], [b, s]) => a - b || r - s)).toEqual(spatial.contents);
        const ids = Object.values(reference.classes)
          .flat()
          .toSorted((a, b) => a - b);
        expect(ids.map((id) => [id, model.storeys.get(id) ?? null])).toEqual(spatial.storeys);
      },
      60000,
    );
  }
});
