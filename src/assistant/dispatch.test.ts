import { beforeAll, expect, test } from "vite-plus/test";
import original from "../../fixtures/models/Building-Architecture.ifc?raw";
import controlled from "../../fixtures/controlled/office.ifc?raw";
import { readIfc, type IfcModel } from "../model/reader";
import { modelContext } from "./context";
import { dispatch, initialView } from "./dispatch";
import { localIntent } from "./intent";
import { query } from "../model/query";

let house: IfcModel, office: IfcModel;
beforeAll(async () => {
  const bytes = new TextEncoder();
  house = await readIfc(bytes.encode(original));
  office = await readIfc(bytes.encode(controlled));
});

test("the ground floor is resolved on this file, never by the translator", () => {
  const manual = query(house, { storey: "#45", ifcClass: "IfcSpace" });
  const result = dispatch(
    house,
    initialView(),
    localIntent("Show me the spaces on the ground floor."),
  );
  expect(result).toMatchObject({ kind: "report", report: { ids: [85, 135] } });
  expect(manual.ids).toEqual([85, 135]);
  expect(query(house, { storey: "third storey" }).issue).toMatch(/not found/);
  expect(query(house, { ifcClass: "IfcWindow" }).ids).toEqual([]);
  expect(query(house, { minArea: 0 })).toMatchObject({ ids: [], unknown: [85, 135] });
  expect(
    query(house, { ifcClass: "IfcSlab", property: "Pset_SlabCommon.FireRating", value: "REI30" })
      .ids,
  ).toContain(53);
  expect(
    query(house, { ifcClass: "IfcSlab", property: "Pset_SlabCommon.FireRating", value: "REI60" })
      .ids,
  ).not.toContain(53);
});

test("no target, duplicate name, unknown operation or unconfirmed proxy cannot move the camera", () => {
  const view = initialView();
  expect(dispatch(office, view, { action: "focus", criteria: { name: "Cedar" } })).toMatchObject({
    kind: "choices",
    ids: [101, 103],
  });
  expect(dispatch(office, view, { action: "isolate", target: "storey" })).toMatchObject({
    kind: "message",
  });
  expect(dispatch(house, view, { action: "list", criteria: { use: "living" } })).toMatchObject({
    kind: "confirm",
  });
  expect(dispatch(house, view, { action: "write", id: 85 })).toMatchObject({ kind: "message" });
  expect(view).toEqual(initialView());
});

test("named inspection reveals the right object without moving the camera or guessing between duplicates", () => {
  const view = { ...initialView(), hidden: new Set([116]), isolated: new Set([85]) };
  const inspect = (name: string) => ({ action: "inspect", criteria: { name } });
  const kitchen = dispatch(house, view, inspect("kitchen"));
  expect(kitchen).toMatchObject({
    kind: "display",
    view: { selected: 116, hidden: new Set(), isolated: null },
  });
  expect(kitchen).not.toHaveProperty("camera");
  expect(dispatch(office, view, inspect("Cedar"))).toMatchObject({
    kind: "choices",
    ids: [101, 103],
  });
  expect(dispatch(house, view, inspect("nonexistent"))).toMatchObject({ kind: "message" });
});

test("uses unrounded comparable net area only and labels partial sums by storey", () => {
  const all = query(office, { use: "Meeting", group: true });
  expect(all.ids).toEqual([101, 102, 103, 104]);
  expect(all.total).toBe(60);
  expect(all.groups).toEqual([
    { storeyId: 30, total: 39, missing: 0, count: 2 },
    { storeyId: 40, total: 21, missing: 1, count: 2 },
  ]);
  const strict = query(office, { use: "Meeting", minArea: 20 });
  expect(strict).toMatchObject({ ids: [103], total: 21, unknown: [104], excluded: [101, 102] });
  expect(query(office, { minArea: 19.99999 }).ids).toEqual([102, 103]);
  expect(
    dispatch(
      office,
      initialView(),
      localIntent("Which meeting rooms are larger than 20 m² across all storeys?"),
    ),
  ).toMatchObject({ kind: "report", report: { ids: [103], total: 21, unknown: [104] } });
});

test("a numeric storey prefix cannot be discarded when matching a different floor", () => {
  const spatial = new Map(house.spatial);
  spatial.set(45, { ...spatial.get(45)!, name: "01 Floor" });
  expect(query({ ...house, spatial }, { storey: "02 Floor" }).issue).toMatch(/not found/);
});

test("signed storey names never select the opposite level", () => {
  const spatial = new Map(office.spatial);
  spatial.set(30, { ...spatial.get(30)!, name: "Level -1" });
  spatial.set(40, { ...spatial.get(40)!, name: "Level 1" });
  const model = { ...office, spatial };
  expect(query(model, { storey: "Level -1" }).ids).toEqual([101, 102]);
  expect(query(model, { storey: "Level 1" }).ids).toEqual([103, 104]);
  const objects = new Map(office.objects);
  objects.set(30, spatial.get(30)!);
  objects.set(40, spatial.get(40)!);
  const context = modelContext(
    { ...model, objects },
    initialView(),
    query(model, {}),
    false,
    "Show Level 1",
    () => undefined,
  );
  expect(context).toContain('Question context: {"id":40,');
  expect(context).not.toContain('Question context: {"id":30,');
});

test("explicit STEP storey targets cannot resolve by a lookalike label", () => {
  const spatial = new Map(office.spatial);
  spatial.set(30, { ...spatial.get(30)!, name: "#40" });
  spatial.set(40, { ...spatial.get(40)!, name: "#999" });
  const model = { ...office, spatial };
  expect(query(model, { storey: "#40" }).ids).toEqual([103, 104]);
  expect(query(model, { storey: "#999" }).issue).toMatch(/not found/);
  const objects = new Map(office.objects);
  objects.set(30, spatial.get(30)!);
  objects.set(40, { ...objects.get(40)!, name: "999" });
  const context = modelContext(
    { ...model, objects },
    initialView(),
    query(model, {}),
    false,
    "Show #999",
    () => undefined,
  );
  expect(context).not.toContain("Question context:");
});

test("share model evidence only after removing credentials and complete paths", () => {
  const path = `confidential/${"x".repeat(160)}.ifc`;
  const objects = new Map(office.objects);
  objects.set(103, { ...objects.get(103)!, name: `Room A/B ${path}`, longName: "token=canary" });
  const properties = new Map(office.properties);
  const fact = { set: "Pset_Asset", id: 1, value: "canary", source: "occurrence" } as const;
  properties.set(103, [
    { ...fact, name: "Password" },
    { ...fact, name: "API_Key" },
    { ...fact, name: "RefreshToken" },
    { ...fact, set: "Client Secrets", name: "Value" },
    { ...fact, name: "Source", value: path },
    { ...fact, name: "URL", value: "https://example.org/doc?sig=canary&expires=tomorrow" },
    { ...fact, name: "Rating", value: "2", unit: "h" },
  ]);
  const model = { ...office, objects, properties };
  const text = modelContext(
    model,
    { ...initialView(), selected: 103 },
    query(model, { property: "Password", value: "canary" }),
    false,
    "Inspect #103",
    () => undefined,
  );
  expect(text).not.toMatch(/confidential|canary|tomorrow|password|api_key|refreshToken|secrets/i);
  expect(text).toContain("Room A/B");
  expect(text).toContain('Selected property: ["Pset_Asset","Rating","2","h"]');
  expect(text).toContain('"netAreaM2":21');
});

test("assistant context and use inspection expose competing values without selecting one", () => {
  const uses = new Map(office.uses);
  uses.set(103, ["Meeting", "Storage"]);
  const model = { ...office, uses };
  const view = { ...initialView(), selected: 103 };
  const context = modelContext(
    model,
    view,
    query(model, {}),
    false,
    "Inspect #103",
    () => undefined,
  );
  expect(context).toContain('"conflictingUses":["Meeting","Storage"]');
  expect(context).not.toMatch(/"id":103,[^\n}]*"use":"Meeting"/);
  expect(dispatch(model, view, { action: "inspect", property: "use" }).message).toMatch(
    /conflict.*Meeting.*Storage/i,
  );
  expect(dispatch(model, view, { action: "inspect", property: "use", id: 101 }).message).toContain(
    "Meeting",
  );
});

test("display criteria distinguish unknown evidence, partial results and definite exclusions", () => {
  const view = initialView();
  expect(
    dispatch(house, view, { action: "highlight", criteria: { use: "Meeting" } }),
  ).toMatchObject({
    kind: "message",
    message: expect.stringMatching(/insufficient evidence.*2/i),
  });
  expect(
    dispatch(office, view, { action: "highlight", criteria: { use: "Storage" } }),
  ).toMatchObject({
    kind: "message",
    message: expect.stringMatching(/no matching/i),
  });
  expect(
    dispatch(office, view, { action: "highlight", criteria: { use: "Meeting", minArea: 20 } }),
  ).toMatchObject({
    kind: "display",
    ids: [103],
    view: { highlighted: new Set([103]) },
    message: expect.stringMatching(/1 unassessed/i),
  });
});

test("conflicting evidence does not create an invented answer", () => {
  const q = office.netFloorAreas.get(103)![0]!;
  const conflicting = {
    ...office,
    netFloorAreas: new Map([[103, [q, { ...q, squareMetres: 22 }]]]),
    uses: new Map([[103, ["Meeting", "Storage"]]]),
  };
  expect(query(conflicting, { minArea: 20 })).toMatchObject({
    unknown: [101, 102, 103, 104],
    total: null,
  });
  expect(query(conflicting, { use: "Meeting" }).ids).toEqual([]);
});

test("incompatible measurement methods require an explicit choice before filtering", () => {
  const base = office.netFloorAreas.get(103)![0]!;
  const areas = new Map(office.netFloorAreas);
  areas.set(103, [base, { ...base, method: "Survey", squareMetres: 18 }]);
  const model = { ...office, netFloorAreas: areas };
  const result = query(model, { minArea: 20 });
  expect(result.issue).toMatch(/measurement methods/);
  expect(result.ids).toEqual([]);
  expect(query(model, { minArea: 20, method: base.method ?? "Unspecified" }).ids).toEqual([103]);
  expect(query(model, { minArea: 20, method: "Survey" }).excluded).toContain(103);
  const uses = new Map(office.uses);
  uses.set(101, ["Storage"]);
  const filtered = query({ ...model, uses }, { use: "Meeting", minArea: 20 });
  expect(filtered.excluded).toEqual([101]);
  expect(filtered.unknown.toSorted((a, b) => a - b)).toEqual([102, 103, 104]);
});

test("visual operations do not mutate selection evidence or result scope", () => {
  const view = { ...initialView(), selected: 103, hidden: new Set([101]) };
  expect(dispatch(office, view, localIntent("Highlight all windows"))).toMatchObject({
    kind: "display",
    ids: [201, 202],
  });
  expect(dispatch(office, view, localIntent("Isolate this storey"))).toMatchObject({
    kind: "display",
    view: { isolated: new Set([40, 103, 104, 202]) },
  });
  expect(dispatch(office, view, { action: "focus", id: 101 })).toMatchObject({
    kind: "display",
    view: { selected: 101, hidden: new Set() },
  });
  expect(dispatch(office, view, { action: "reset" })).toMatchObject({
    kind: "display",
    view: initialView(),
  });
  expect(dispatch(house, initialView(), { action: "separate" })).toMatchObject({ kind: "message" });
  expect(query(office, { use: "Meeting" }).total).toBe(60);
});
