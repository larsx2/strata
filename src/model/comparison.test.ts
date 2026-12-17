import { beforeAll, expect, test } from "vite-plus/test";
import controlled from "../../fixtures/controlled/office.ifc?raw";
import { readIfc, type IfcModel } from "./reader";
import type { Criteria } from "./contract";
import { query } from "./query";
import { compareStoreys } from "./query";

// Expectations come from fixtures/controlled/KEY.md: Cedar #101 19 m² and Birch #102 20 m² on
// ground #30, Cedar #103 21 m² and Maple #104 without area on upper #40.
const GROUND = 30;
const UPPER = 40;
const meetingOver20 = { use: "Meeting", minArea: 20 } as const;
const meeting = { use: "Meeting" } as const;

let office: IfcModel;
beforeAll(async () => {
  office = await readIfc(new TextEncoder().encode(controlled));
});

const empty = (storeyId: number | null) => ({
  storeyId,
  matches: 0,
  total: null,
  missing: 0,
  unassessed: [],
  ids: [],
});

function withArea(model: IfcModel, id: number, squareMetres: number) {
  const source = office.netFloorAreas.get(103)![0]!;
  const areas = new Map(model.netFloorAreas);
  areas.set(id, [{ ...source, value: squareMetres, squareMetres }]);
  return { ...model, netFloorAreas: areas };
}

function withoutStorey(model: IfcModel, ...ids: number[]) {
  const storeys = new Map(model.storeys);
  for (const id of ids) storeys.delete(id);
  return { ...model, storeys };
}

// The comparison adds nothing to the query and places every match on exactly one level.
function expectConsistent(model: IfcModel, criteria: Criteria) {
  const { report, levels, leaders } = compareStoreys(model, criteria);
  expect(report).toEqual(query(model, criteria));
  const ids = levels.flatMap((level) => level.ids);
  expect(ids.toSorted((a, b) => a - b)).toEqual(report.ids.toSorted((a, b) => a - b));
  for (const level of levels) {
    expect(level.ids).toHaveLength(level.matches);
    for (const id of level.ids) expect(model.storeys.get(id) ?? null).toBe(level.storeyId);
  }
  expect(leaders).not.toContain(null);
}

test("the upper floor leads meeting rooms above 20 m², and empty floors stay listed", () => {
  const result = compareStoreys(office, meetingOver20);
  expect(result.levels).toEqual([
    empty(GROUND),
    {
      storeyId: UPPER,
      matches: 1,
      total: 21,
      missing: 0,
      unassessed: [{ id: 104, reason: "area" }],
      ids: [103],
    },
    empty(null),
  ]);
  expect(result.leaders).toEqual([UPPER]);
  expectConsistent(office, meetingOver20);
});

test("tied unrounded subtotals return every leader; a tiny difference breaks the tie", () => {
  const tied = withArea(office, 104, 18);
  expect(compareStoreys(tied, meeting).leaders).toEqual([GROUND, UPPER]);
  expectConsistent(tied, meeting);

  const ahead = withArea(office, 104, 18.000000001);
  expect(compareStoreys(ahead, meeting).leaders).toEqual([UPPER]);
  const behind = withArea(office, 104, 17.999999999);
  expect(compareStoreys(behind, meeting).leaders).toEqual([GROUND]);
});

test("no matches anywhere gives no leader and lists every level", () => {
  const result = compareStoreys(office, { ...meeting, minArea: 100 });
  expect(result.levels.map((level) => level.storeyId)).toEqual([GROUND, UPPER, null]);
  expect(result.levels.every((level) => level.matches === 0 && level.total === null)).toBe(true);
  expect(result.leaders).toEqual([]);
});

test("a recorded zero is a known subtotal that can lead, unlike an empty floor", () => {
  const model = withArea(office, 104, 0);
  const maple = compareStoreys(model, { name: "Maple" });
  expect(maple.levels).toEqual([
    empty(GROUND),
    {
      storeyId: UPPER,
      matches: 1,
      total: 0,
      missing: 0,
      unassessed: [],
      ids: [104],
    },
    empty(null),
  ]);
  expect(maple.leaders).toEqual([UPPER]);
  expect(compareStoreys(model, meeting).leaders).toEqual([GROUND]);
  expectConsistent(model, { name: "Maple" });
});

test("a match without area is missing, not zero, and ranks only its known subtotal", () => {
  const maple = compareStoreys(office, { name: "Maple" });
  expect(maple.levels[1]).toEqual({
    storeyId: UPPER,
    matches: 1,
    total: null,
    missing: 1,
    unassessed: [],
    ids: [104],
  });
  expect(maple.leaders).toEqual([]);

  const all = compareStoreys(office, meeting);
  expect(all.levels[1]).toMatchObject({
    total: 21,
    missing: 1,
    ids: [103, 104],
  });
  expect(all.leaders).toEqual([GROUND]);
  expectConsistent(office, meeting);
});

test("mixed measurement methods give no conclusion until a method is chosen", () => {
  const base = office.netFloorAreas.get(103)![0]!;
  const areas = new Map(office.netFloorAreas);
  areas.set(103, [base, { ...base, method: "Survey", squareMetres: 18 }]);
  const model = { ...office, netFloorAreas: areas };
  for (const criteria of [meetingOver20, meeting]) {
    const result = compareStoreys(model, criteria);
    expect(result.report.issue).toMatch(/measurement methods/);
    expect(result.levels.every((level) => level.total === null)).toBe(true);
    expect(result.leaders).toEqual([]);
    expectConsistent(model, criteria);
  }
  const strict = compareStoreys(model, meetingOver20);
  expect(strict.levels[1]!.unassessed).toEqual([
    { id: 103, reason: "method" },
    { id: 104, reason: "area" },
  ]);
  const chosen = compareStoreys(model, { ...meeting, method: "Survey" });
  expect(chosen.levels[1]).toMatchObject({ total: 18, missing: 1 });
  expect(chosen.leaders).toEqual([UPPER]);
});

test("the unassigned bucket is reported but never wins", () => {
  const orphan = withoutStorey(office, 103);
  const strict = compareStoreys(orphan, meetingOver20);
  expect(strict.levels[2]).toEqual({
    storeyId: null,
    matches: 1,
    total: 21,
    missing: 0,
    unassessed: [],
    ids: [103],
  });
  expect(strict.leaders).toEqual([]);
  expectConsistent(orphan, meetingOver20);

  const ground = withoutStorey(office, 101, 102);
  const all = compareStoreys(ground, meeting);
  expect(all.levels[2]).toMatchObject({ total: 39, ids: [101, 102] });
  expect(all.leaders).toEqual([UPPER]);
});

test("a storey filter compares only that storey; an absent storey has no levels", () => {
  const upper = compareStoreys(office, {
    ...meetingOver20,
    storey: `#${UPPER}`,
  });
  expect(upper.levels.map((level) => level.storeyId)).toEqual([UPPER]);
  expect(upper.leaders).toEqual([UPPER]);
  const unassigned = compareStoreys(office, {
    ...meetingOver20,
    storey: "Unassigned",
  });
  expect(unassigned.levels).toEqual([empty(null)]);
  expect(unassigned.leaders).toEqual([]);

  const absent = compareStoreys(office, { ...meetingOver20, storey: "#999" });
  expect(absent.report.issue).toMatch(/not found/);
  expect(absent).toMatchObject({ levels: [], leaders: [] });
});
