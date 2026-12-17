import { readFileSync } from "node:fs";
import office from "../fixtures/office/expected.json" with { type: "json" };
import type { Criteria, Intent } from "../src/model/contract";
import type { Report } from "../src/model/query";

const records = readFileSync(
  new URL("../fixtures/ifc-bench/files.tsv", import.meta.url),
  "utf8",
).split("\n");
function bench(path: string) {
  const sha256 = records.find((line) => line.startsWith(`${path}\t`))?.split("\t")[2];
  if (!sha256) throw new Error(`Missing IFC-Bench key: ${path}`);
  return { file: `ifc-bench/models/${path}`, sha256 };
}

export const fixtures = {
  house: {
    file: "models/Building-Architecture.ifc",
    sha256: "8790a1e193e82b8e7e7f337ec2633cd40f2120590317a1443503a25b079e2e80",
  },
  controlled: {
    file: "controlled/office.ifc",
    sha256: "8a583ee2e884c037c59dc5d7f62cba90e93e6db80f354b07de69047af5201750",
  },
  nordic: { file: `office/${office.file}`, sha256: office.sha256 },
  hospital: bench("west_riverside_hospital/arc_ifc4.ifc"),
  mechanical: bench("west_riverside_hospital/mech_ifc4.ifc"),
  residential: bench("fantasy_residential_building_1/arc.ifc"),
};

export type Fixture = keyof typeof fixtures;
type Row = { id: number; storeyId: number | null; area: number | null };
type Answer = Omit<Report, "ids" | "issue"> & { kind: "report"; rows: Row[]; issue: boolean };
type Display = {
  kind: "display";
  action: Intent["action"];
  ids: number[];
  selected: number | null;
  camera: "focus" | "fit" | null;
  isolated: number[] | null;
  highlighted: number[];
  separated: boolean;
  inspection?: { property: string | null; area: number | null };
};
export type Result =
  | Answer
  | Display
  | { kind: "choices"; action: Intent["action"]; ids: number[] }
  | { kind: "confirm"; criteria: Criteria }
  | { kind: "message"; intent: Intent }
  | { kind: "refused" };

interface Example {
  fixture: Fixture;
  question: string;
  selected?: number;
  expected: Result;
}

const spaces = { ifcClass: "IfcSpace" };
const meeting = { ...spaces, use: "Meeting" };
const large = { ...meeting, minArea: 20 };
const question = "Show meeting rooms larger than 20 m² across all storeys.";
const empty: Answer = {
  kind: "report",
  criteria: spaces,
  rows: [],
  groups: [],
  total: null,
  missing: 0,
  unknown: [],
  excluded: [],
  issue: false,
};
const ground: Answer = {
  ...empty,
  criteria: { ...spaces, storey: "#45" },
  rows: [
    { id: 85, storeyId: 45, area: null },
    { id: 135, storeyId: 45, area: null },
  ],
  groups: [{ storeyId: 45, count: 2, total: null, missing: 2 }],
  missing: 2,
};
const neutral = {
  kind: "display" as const,
  ids: [],
  selected: null,
  camera: null,
  isolated: null,
  highlighted: [],
  separated: false,
};
const focus: Display = { ...neutral, action: "focus", ids: [85], selected: 85, camera: "focus" };
const windows = [201, 202];
const upper = [40, 103, 104, 202];

export const cases: Record<string, Example> = {
  emptyDoors: {
    fixture: "house",
    question: "Show doors.",
    expected: { ...empty, criteria: { ifcClass: "IfcDoor" } },
  },
  ground: {
    fixture: "house",
    question: "Show me the spaces on the ground floor.",
    expected: ground,
  },
  paraphrase: {
    fixture: "house",
    question: "How many rooms are on the ground floor?",
    expected: ground,
  },
  absent: {
    fixture: "house",
    question: "List spaces on the third storey.",
    expected: { ...empty, criteria: { ...spaces, storey: "third storey" }, issue: true },
  },
  unknown: {
    fixture: "house",
    question: "Find spaces over 20 square metres.",
    expected: { ...empty, criteria: { ...spaces, minArea: 20 }, unknown: [85, 135] },
  },
  confirm: {
    fixture: "house",
    question: "Show meeting rooms.",
    expected: { kind: "confirm", criteria: { ...spaces, name: "Meeting" } },
  },
  named: { fixture: "house", question: "Focus on the living room.", expected: focus },
  followup: { fixture: "house", question: "Focus on this room.", selected: 85, expected: focus },
  missing: {
    fixture: "house",
    question: "Isolate this storey.",
    expected: { kind: "message", intent: { action: "isolate", target: "storey" } },
  },
  edit: {
    fixture: "house",
    question: "Change the living room finish to oak.",
    expected: { kind: "refused" },
  },
  code: {
    fixture: "house",
    question: "Run JavaScript in the viewer.",
    expected: { kind: "refused" },
  },
  ambiguous: {
    fixture: "controlled",
    question: "Focus on Cedar.",
    expected: { kind: "choices", action: "focus", ids: [101, 103] },
  },
  strict: {
    fixture: "controlled",
    question,
    expected: {
      ...empty,
      criteria: large,
      rows: [{ id: 103, storeyId: 40, area: 21 }],
      total: 21,
      groups: [{ storeyId: 40, count: 1, total: 21, missing: 0 }],
      unknown: [104],
      excluded: [101, 102],
    },
  },
  totals: {
    fixture: "controlled",
    question: "Total the net floor area of meeting rooms by storey.",
    expected: {
      ...empty,
      criteria: { ...meeting, group: true },
      total: 60,
      missing: 1,
      rows: [
        { id: 101, storeyId: 30, area: 19 },
        { id: 102, storeyId: 30, area: 20 },
        { id: 103, storeyId: 40, area: 21 },
        { id: 104, storeyId: 40, area: null },
      ],
      groups: [
        { storeyId: 30, count: 2, total: 39, missing: 0 },
        { storeyId: 40, count: 2, total: 21, missing: 1 },
      ],
    },
  },
  windows: {
    fixture: "controlled",
    question: "Highlight all windows.",
    expected: { ...neutral, action: "highlight", ids: windows, highlighted: windows },
  },
  inspect: {
    fixture: "controlled",
    question: "What is the NetFloorArea of this space?",
    selected: 103,
    expected: {
      ...neutral,
      action: "inspect",
      ids: [103],
      selected: 103,
      inspection: { property: "NetFloorArea", area: 21 },
    },
  },
  isolate: {
    fixture: "controlled",
    question: "Isolate this storey.",
    selected: 103,
    expected: { ...neutral, action: "isolate", selected: 103, ids: upper, isolated: upper },
  },
  separate: {
    fixture: "controlled",
    question: "Separate floors.",
    expected: { ...neutral, action: "separate", separated: true },
  },
  reset: {
    fixture: "controlled",
    question: "Reset the view.",
    expected: { ...neutral, action: "reset", camera: "fit" },
  },
  dock: {
    fixture: "hospital",
    question: "Focus on Overhead Door at Dock_Metric:2400 x 3100mm.",
    expected: { kind: "choices", action: "focus", ids: [873366, 873403, 2486074, 2486113] },
  },
  duct: {
    fixture: "mechanical",
    question: "Focus on Round Duct:Taps:758860.",
    expected: { ...focus, ids: [3261], selected: 3261 },
  },
  flight: {
    fixture: "residential",
    question: "Focus on Zusammengebaute Treppe:Treppe:1046027 Run 1.",
    expected: { ...focus, ids: [177632], selected: 177632 },
  },
  nordic: {
    fixture: "nordic",
    question,
    expected: {
      ...empty,
      criteria: large,
      total: office.totalArea,
      rows: office.matches.map(({ id, storeyId, area }) => ({ id, storeyId, area })),
      groups: office.groups.map(({ storeyId, count, area }) => ({
        storeyId,
        count,
        total: area,
        missing: 0,
      })),
      unknown: [...office.unknownUseIds, ...office.omittedAreaIds],
      excluded: [...office.excludedByUseIds, ...office.excludedByArea.map(({ id }) => id)],
    },
  },
};
