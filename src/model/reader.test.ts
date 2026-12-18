/// <reference types="vite-plus/client" />
import { expect, test } from "vite-plus/test";
import house from "../../fixtures/models/Building-Architecture.ifc?raw";
import { readIfc, spacesOnStorey } from "./reader";

const encode = (text: string) => new TextEncoder().encode(text);
const expected = [
  {
    id: 35,
    ifcClass: "IfcBuilding",
    name: "Single-family house",
    globalId: "0c$N1CTon2BB2Sp89385G8",
  },
  {
    id: 45,
    ifcClass: "IfcBuildingStorey",
    name: "00 groundfloor",
    globalId: "1Ano2ZUxnEIvVQ_beukl8b",
  },
  { id: 85, ifcClass: "IfcSpace", name: "living room", globalId: "0xY$LvXaDEswJDk_VU74C_" },
  { id: 135, ifcClass: "IfcSpace", name: "entry hall", globalId: "18QhMtUIXBvQktPHXXxs7H" },
];

test("returns detached building, storey and space identities, not furniture", async () => {
  const { spatial } = await readIfc(encode(house));
  expect(spatial.size).toBe(expected.length);
  expect([...spatial.values()]).toEqual(expect.arrayContaining(expected));
});

test("the kitchen and roof parts retain their direct assembly parents", async () => {
  const { enclosing } = await readIfc(encode(house));
  expect(enclosing.get(116)).toBe(85);
  expect(enclosing.get(85)).toBe(45);
  expect(enclosing.get(45)).toBe(35);
  expect(enclosing.get(35)).toBe(28);
  expect(enclosing.get(28)).toBe(21);
  expect(enclosing.get(261)).toBe(252);
  expect(enclosing.get(285)).toBe(252);
});

test("a missing name stays null without merging or guessing identities", async () => {
  const unnamed = house.replace("#1,'living room',", "#1,$,");
  const model = await readIfc(encode(unnamed));
  expect(model.spatial.get(85)?.name).toBeNull();
});

test("rejects a truncated export after #86 and can reopen the complete house", async () => {
  const partial = house.slice(0, house.indexOf(";", house.indexOf("#86=")) + 1);
  await expect(readIfc(encode(partial))).rejects.toMatchObject({ code: "unreadable" });
  const reopened = await readIfc(encode(house));
  expect([...reopened.spatial.values()]).toEqual(expect.arrayContaining(expected));
});

test.each([
  "",
  "not an IFC model",
  house.replace(/DATA;[\s\S]*?ENDSEC;/, "DATA;\ninvalid;\nENDSEC;"),
])("malformed data is not an empty building (%#)", async (input) => {
  await expect(readIfc(encode(input))).rejects.toMatchObject({ code: "unreadable" });
});

test.each(["IFC2X3", "IFC4X3_ADD2", "IFC99"])(
  "distinguishes unsupported %s from damaged input",
  async (schema) => {
    const input = house.replace("FILE_SCHEMA(('IFC4'))", `FILE_SCHEMA(('${schema}'))`);
    await expect(readIfc(encode(input))).rejects.toMatchObject({ code: "unsupported-schema" });
  },
);

test("traces building, storey, spaces and furniture through distinct source relationships", async () => {
  const model = await readIfc(encode(house));
  const result = spacesOnStorey(model, 45);
  expect(result.status).toBe("found");
  if (result.status !== "found") return;

  expect(result.building).toMatchObject({ id: 35, relationshipId: 46 });
  expect(result.spaces).toHaveLength(2);
  expect(result.spaces).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: 85,
        relationshipId: 86,
        netFloorAreas: null,
        contents: [
          {
            id: 116,
            name: "kitchen",
            ifcClass: "IfcFurniture",
            globalId: "2e9pghUJbBqR4jTInsONQT",
            relationshipId: 119,
          },
        ],
      }),
      expect.objectContaining({ id: 135, relationshipId: 86, contents: [], netFloorAreas: null }),
    ]),
  );
});

test("distinguishes an absent storey from a present storey with no recorded spaces", async () => {
  const unassigned = house.replace(/^#(?:46|86)=.*$/gm, "");
  const model = await readIfc(encode(unassigned));
  expect(spacesOnStorey(model, 999)).toEqual({ status: "absent-storey" });
  expect(spacesOnStorey(model, 85)).toEqual({ status: "absent-storey" });
  expect(spacesOnStorey(model, 45)).toMatchObject({ status: "found", building: null, spaces: [] });
  expect(model.spatial.get(85)?.name).toBe("living room");
  expect(model.spatial.get(135)?.name).toBe("entry hall");
});

test("matches distinct space IDs, not labels, order or repeated references", async () => {
  const sameName = house
    .replace("#1,'entry hall',", "#1,'living room',")
    .replace("(#85,#135)", "(#135,#85,#85)");
  const result = spacesOnStorey(await readIfc(encode(sameName)), 45);
  expect(result.status).toBe("found");
  if (result.status !== "found") return;
  expect(result.spaces.map((space) => space.id).toSorted((a, b) => a - b)).toEqual([85, 135]);
  expect(result.spaces.map((space) => space.name)).toEqual(["living room", "living room"]);
});

test.each([
  ["#45,(#85,#135)", "#45,(#85,#9999)"],
  ["#45,(#85,#135)", "#9999,(#85,#135)"],
  ["(#116),#85", "(#9999),#85"],
  ["(#116),#85", "(#116),#9999"],
])(
  "rejects broken relationship %s → %s instead of silently dropping evidence",
  async (from, to) => {
    await expect(readIfc(encode(house.replace(from, to)))).rejects.toMatchObject({
      code: "unreadable",
    });
  },
);

// Add facts only to the in-memory copy. #16 is the house's project area unit.
const roomQuantities = `
#500=IFCQUANTITYAREA('NetFloorArea',$,$,0.,$);
#501=IFCQUANTITYAREA('GrossFloorArea',$,$,90.,$);
#502=IFCELEMENTQUANTITY('0RKb$w9MP4zhtUpGwp1CMW',#1,'Qto_SpaceBaseQuantities',$,'BaseQuantities',(#500,#501));
#503=IFCRELDEFINESBYPROPERTIES('12_r2anT97wfalc$$ec1C7',#1,$,$,(#85),#502);
`;
const measuredHouse = house.replace(/ENDSEC;\s*END-ISO/, roomQuantities + "ENDSEC;\nEND-ISO");

test("keeps zero with the project area unit, not the length unit or gross area", async () => {
  const model = await readIfc(encode(measuredHouse));
  const result = spacesOnStorey(model, 45);
  expect(result.status).toBe("found");
  if (result.status !== "found") return;
  expect(result.spaces.find((space) => space.id === 85)?.netFloorAreas).toEqual([
    {
      value: 0,
      squareMetres: 0,
      unit: { id: 16, source: "project", label: "m²" },
      quantityId: 500,
      setId: 502,
      relationshipId: 503,
      method: "BaseQuantities",
    },
  ]);
  expect(result.spaces.find((space) => space.id === 135)?.netFloorAreas).toBeNull();
});

test("preserves conflicting values and explicit units across directly assigned sets", async () => {
  const extra = `
#504=IFCSIUNIT(*,.AREAUNIT.,.MILLI.,.SQUARE_METRE.);
#505=IFCQUANTITYAREA('NetFloorArea',$,#504,21316500.,$);
#506=IFCELEMENTQUANTITY('0RKb$w9MP4zhtUpGwp1CMX',#1,'Qto_SpaceBaseQuantities',$,'Survey',(#505));
`;
  const input = measuredHouse
    .replace("#500=", extra + "#500=")
    .replace("(#85),#502);", "(#85,#135),IFCPROPERTYSETDEFINITIONSET((#502,#506)));");
  const model = await readIfc(encode(input));
  for (const id of [85, 135]) {
    const areas = model.netFloorAreas.get(id);
    expect(areas).toHaveLength(2);
    expect(areas).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ value: 0, quantityId: 500, setId: 502 }),
        {
          value: 21316500,
          squareMetres: 21.3165,
          unit: { id: 504, source: "explicit", label: "mm²" },
          quantityId: 505,
          setId: 506,
          relationshipId: 503,
          method: "Survey",
        },
      ]),
    );
  }
});

test("does not infer an area unit from project length units", async () => {
  const input = measuredHouse.replace("(#15,#16,#17)", "(#15,#17)");
  const model = await readIfc(encode(input));
  expect(model.netFloorAreas.get(85)).toMatchObject([{ value: 0, unit: null }]);
});

test.each([
  ["Qto_SpaceBaseQuantities", "Qto_SlabBaseQuantities"],
  ["'NetFloorArea'", "'GrossFloorArea'"],
  ["(#85),#502", "(#53),#502"],
])("ignores unrelated area evidence: %s → %s", async (from, to) => {
  const model = await readIfc(encode(measuredHouse.replace(from, to)));
  expect(model.netFloorAreas.has(85)).toBe(false);
});

test.each([
  ["(#85),#502", "(#85),#9999"],
  ["(#500,#501)", "(#9999,#501)"],
  ["'NetFloorArea',$,$,0.", "'NetFloorArea',$,#9999,0."],
  ["'NetFloorArea',$,$,0.", "'NetFloorArea',$,#15,0."],
])("rejects broken space quantity evidence: %s → %s", async (from, to) => {
  await expect(readIfc(encode(measuredHouse.replace(from, to)))).rejects.toMatchObject({
    code: "unreadable",
  });
});
