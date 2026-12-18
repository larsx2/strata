import { beforeAll, expect, test } from "vite-plus/test";
import controlled from "../../fixtures/controlled/office.ifc?raw";
import { readIfc, type IfcModel } from "./reader";
import type { Criteria } from "./contract";
import { compareStoreys, query } from "./query";

// Expectations come from fixtures/controlled/KEY.md, not from importer output.
const GROUND = 30;
const UPPER = 40;
const meetingOver20 = { use: "Meeting", minArea: 20 } as const;

let office: IfcModel;
beforeAll(async () => {
  office = await readIfc(new TextEncoder().encode(controlled));
});

// Every candidate is counted once: matched, unassessed or excluded, on exactly one storey.
function expectNoDoubleCounting(model: IfcModel, criteria: Criteria) {
  const { report, levels: storeys } = compareStoreys(model, criteria);
  const unassessed = storeys.flatMap((s) => s.unassessed.map(({ id }) => id));
  expect(new Set(unassessed).size).toBe(unassessed.length);
  expect(unassessed.toSorted((a, b) => a - b)).toEqual(report.unknown.toSorted((a, b) => a - b));
  expect(storeys.reduce((sum, s) => sum + s.matches, 0)).toBe(report.ids.length);
  for (const group of report.groups)
    expect(storeys.find((s) => s.storeyId === group.storeyId)?.matches).toBe(group.count);
  const seen = [...report.ids, ...report.unknown, ...report.excluded];
  expect(new Set(seen).size).toBe(seen.length);
  for (const s of storeys)
    for (const { id } of s.unassessed) expect(model.storeys.get(id) ?? null).toBe(s.storeyId);
}

test("the report is unchanged: same matches, unknown IDs, groups and totals as query", () => {
  for (const criteria of [
    meetingOver20,
    { use: "Meeting", group: true },
    { minArea: 19.99999 },
    { ifcClass: "*" },
    { storey: "#40" },
  ]) {
    expect(compareStoreys(office, criteria).report).toEqual(query(office, criteria));
    expectNoDoubleCounting(office, criteria);
  }
});

test("Maple is unassessed for missing area on the upper floor, and the ground floor is listed with no matches", () => {
  const { report, levels: storeys } = compareStoreys(office, meetingOver20);
  expect(report).toMatchObject({
    ids: [103],
    total: 21,
    unknown: [104],
    excluded: [101, 102],
  });
  expect(storeys).toMatchObject([
    { storeyId: GROUND, matches: 0, unassessed: [] },
    { storeyId: UPPER, matches: 1, unassessed: [{ id: 104, reason: "area" }] },
    { storeyId: null, matches: 0, unassessed: [] },
  ]);
});

test("a floor with no matches still reports its unassessed candidates and why", () => {
  const uses = new Map(office.uses);
  uses.delete(101);
  uses.set(102, ["Meeting", "Storage"]);
  const model = { ...office, uses };
  const { levels: storeys } = compareStoreys(model, meetingOver20);
  expect(storeys[0]).toMatchObject({
    storeyId: GROUND,
    matches: 0,
    unassessed: [
      { id: 101, reason: "use" },
      { id: 102, reason: "use" },
    ],
  });
  expect(compareStoreys(model, { ...meetingOver20, storey: `#${GROUND}` }).levels).toEqual([
    storeys[0],
  ]);
  expectNoDoubleCounting(model, meetingOver20);
});

test("unassigned candidates stay in the unassigned bucket and are never placed by elevation", () => {
  const storeyMap = new Map(office.storeys);
  storeyMap.delete(104);
  const model = { ...office, storeys: storeyMap };
  const { levels: storeys } = compareStoreys(model, meetingOver20);
  expect(storeys).toMatchObject([
    { storeyId: GROUND, matches: 0, unassessed: [] },
    { storeyId: UPPER, matches: 1, unassessed: [] },
    { storeyId: null, matches: 0, unassessed: [{ id: 104, reason: "area" }] },
  ]);
  expect(compareStoreys(model, { ...meetingOver20, storey: "Unassigned" }).levels).toEqual([
    storeys[2],
  ]);
  expectNoDoubleCounting(model, meetingOver20);

  const furniture = {
    ifcClass: "IfcFurniture",
    property: "Pset_StrataAbsent.Value",
  };
  expect(compareStoreys(office, furniture).levels).toMatchObject([
    {
      storeyId: GROUND,
      matches: 0,
      unassessed: [{ id: 302, reason: "property" }],
    },
    { storeyId: UPPER, matches: 0, unassessed: [] },
    {
      storeyId: null,
      matches: 0,
      unassessed: [{ id: 301, reason: "property" }],
    },
  ]);
  expectNoDoubleCounting(office, furniture);
});

test("a recorded zero area is known evidence, not an unassessed candidate", () => {
  const source = office.netFloorAreas.get(103)![0]!;
  const areas = new Map(office.netFloorAreas);
  areas.set(104, [{ ...source, value: 0, squareMetres: 0 }]);
  const model = { ...office, netFloorAreas: areas };
  expect(compareStoreys(model, { name: "Maple" }).report.groups).toEqual([
    { storeyId: UPPER, count: 1, total: 0, missing: 0 },
  ]);
  const strict = compareStoreys(model, meetingOver20);
  expect(strict.report).toMatchObject({
    ids: [103],
    unknown: [],
    excluded: [101, 102, 104],
  });
  expect(strict.levels.every((s) => s.unassessed.length === 0)).toBe(true);
  const all = compareStoreys(model, { use: "Meeting", group: true });
  expect(all.report).toMatchObject({ total: 60, missing: 0 });
  expect(all.levels.find((s) => s.storeyId === UPPER)).toMatchObject({
    storeyId: UPPER,
    matches: 2,
    unassessed: [],
  });
  expectNoDoubleCounting(model, meetingOver20);
});

test("mixed measurement methods are distinct from missing area and from missing use", () => {
  const base = office.netFloorAreas.get(103)![0]!;
  const areas = new Map(office.netFloorAreas);
  areas.set(103, [base, { ...base, method: "Survey", squareMetres: 18 }]);
  const uses = new Map(office.uses);
  uses.set(101, ["Storage"]);
  uses.delete(102);
  const model = { ...office, netFloorAreas: areas, uses };
  const { report, levels: storeys } = compareStoreys(model, meetingOver20);
  expect(report.issue).toMatch(/measurement methods/);
  expect(report).toMatchObject({ ids: [], excluded: [101] });
  expect(storeys).toMatchObject([
    { storeyId: GROUND, matches: 0, unassessed: [{ id: 102, reason: "use" }] },
    {
      storeyId: UPPER,
      matches: 0,
      unassessed: [
        { id: 103, reason: "method" },
        { id: 104, reason: "area" },
      ],
    },
    { storeyId: null, matches: 0, unassessed: [] },
  ]);
  expectNoDoubleCounting(model, meetingOver20);

  const chosen = compareStoreys(model, { ...meetingOver20, method: "Survey" });
  expect(chosen.report.excluded).toContain(103);
  expect(chosen.levels.flatMap((s) => s.unassessed)).toEqual([
    { id: 102, reason: "use" },
    { id: 104, reason: "area" },
  ]);
});

test("different single methods prevent comparison without masking earlier blockers", () => {
  const areas = new Map(office.netFloorAreas);
  areas.set(103, [{ ...areas.get(103)![0]!, method: "Survey" }]);
  const uses = new Map(office.uses);
  uses.delete(104);
  const model = { ...office, netFloorAreas: areas, uses };
  const { levels: storeys } = compareStoreys(model, meetingOver20);
  expect(storeys.flatMap((level) => level.unassessed).toSorted((a, b) => a.id - b.id)).toEqual([
    { id: 101, reason: "method" },
    { id: 102, reason: "method" },
    { id: 103, reason: "method" },
    { id: 104, reason: "use" },
  ]);
  expectNoDoubleCounting(model, meetingOver20);
});

test("an absent storey returns the query issue and no storey accounting", () => {
  const absent = compareStoreys(office, {
    ...meetingOver20,
    storey: "#999",
  });
  expect(absent.report.issue).toMatch(/not found/);
  expect(absent.levels).toEqual([]);
});
