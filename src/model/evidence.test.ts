/// <reference types="vite-plus/client" />
import { expect, test } from "vite-plus/test";
import house from "../../fixtures/models/Building-Architecture.ifc?raw";
import controlled from "../../fixtures/controlled/office.ifc?raw";
import { readIfc } from "./reader";

function readHouse(records = "", text = house) {
  const input = text.replace(/ENDSEC;\s*END-ISO/, () => records + "ENDSEC;\nEND-ISO");
  return readIfc(new TextEncoder().encode(input));
}

test("indexes products without types and resolves space containment and nested parts", async () => {
  const model = await readHouse(
    "",
    house.replace("(#252,#303,#319,#337),#28", "(#252,#303,#319,#337),#45"),
  );
  expect(model.objects.get(21)?.ifcClass).toBe("IfcSite");
  expect(model.objects.get(116)?.ifcClass).toBe("IfcFurniture");
  expect(model.objects.has(114)).toBe(false);
  expect(model.elevations.get(45)).toBe(0);
  for (const id of [45, 85, 116, 252, 261, 285]) expect(model.storeys.get(id)).toBe(45);
  expect(model.storeys.has(355)).toBe(false);
});

test("distinguishes the controlled office occurrences, their assignments and net areas", async () => {
  const model = await readIfc(new TextEncoder().encode(controlled));
  expect(model.elevations.get(40)).toBe(4);
  expect(model.storeys.get(201)).toBe(30);
  expect(model.storeys.get(202)).toBe(40);
  expect(model.objects.get(301)?.name).toBe("Bench");
  expect(model.storeys.has(301)).toBe(false);
  expect(model.objects.get(302)?.name).toBe("Desk");
  expect(model.storeys.get(302)).toBe(30);
  for (const id of [101, 102, 103, 104]) expect(model.uses.get(id)).toEqual(["Meeting"]);
  expect(model.netFloorAreas.get(101)?.[0]?.squareMetres).toBe(19);
  expect(model.netFloorAreas.get(102)?.[0]?.squareMetres).toBe(20);
  expect(model.netFloorAreas.get(103)).toMatchObject([
    { value: 21000000, squareMetres: 21, unit: { id: 8, source: "explicit" } },
  ]);
  expect(model.netFloorAreas.has(104)).toBe(false);
});

test("keeps the long name separate from an explicit room use", async () => {
  const model = await readHouse("", house.replace("#113,'living room'", "#113,'Meeting'"));
  expect(model.objects.get(85)).toMatchObject({ name: "living room", longName: "Meeting" });
  expect(model.uses.has(85)).toBe(false);
});

test("keeps both slab fire ratings with their origins and does not treat labels as uses", async () => {
  const model = await readHouse();
  expect(model.properties.get(53)).toEqual(
    expect.arrayContaining([
      { id: 50, source: "type", set: "Pset_SlabCommon", name: "FireRating", value: "REI60" },
      { id: 56, source: "occurrence", set: "Pset_SlabCommon", name: "FireRating", value: "REI30" },
      expect.objectContaining({ id: 55, value: "false" }),
    ]),
  );
  expect(model.uses.has(85)).toBe(false);
});

test("retains competing occurrence uses above type defaults and resolves property units", async () => {
  const model = await readHouse(
    `
#500=IFCPROPERTYSINGLEVALUE('OccupancyType',$,IFCLABEL('Storage'),$);
#501=IFCPROPERTYSET('0RKb$w9MP4zhtUpGwp1CMW',#1,'Pset_SpaceCommon',$,(#500));
#502=IFCPROPERTYSINGLEVALUE('OccupancyType',$,IFCLABEL('Meeting'),$);
#503=IFCPROPERTYSINGLEVALUE('Height',$,IFCLENGTHMEASURE(2300.),$);
#504=IFCPROPERTYSINGLEVALUE('Width',$,IFCLENGTHMEASURE(3.),#19);
#505=IFCPROPERTYSET('0RKb$w9MP4zhtUpGwp1CMX',#1,'Pset_SpaceCommon',$,(#502,#503,#504));
#506=IFCRELDEFINESBYPROPERTIES('12_r2anT97wfalc$$ec1C7',#1,$,$,(#85),#505);
#507=IFCPROPERTYSINGLEVALUE('OccupancyType',$,IFCLABEL('Office'),$);
#508=IFCPROPERTYSET('0RKb$w9MP4zhtUpGwp1CMY',#1,'Pset_SpaceCommon',$,(#507));
#509=IFCRELDEFINESBYPROPERTIES('12_r2anT97wfalc$$ec1C8',#1,$,$,(#85),#508);
`,
    house
      .replace("$,$,$,'883849'", "$,(#501),$,'883849'")
      .replace("(#85),#83", "(#85,#135),#83")
      .replace(/^#134=.*$/m, ""),
  );
  expect(model.uses.get(135)).toEqual(["Storage"]);
  expect(model.uses.get(85)?.toSorted()).toEqual(["Meeting", "Office"]);
  expect(model.properties.get(85)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: 503, value: "2300", unit: "mm" }),
      expect.objectContaining({ id: 504, value: "3", unit: "m" }),
    ]),
  );
});

test("rejects a compact property list that expands beyond the model budget", async () => {
  const values = Array(2500).fill("IFCLABEL('A')").join(",");
  const targets = Array(2500).fill("#116").join(",");
  await expect(
    readHouse(`
#500=IFCPROPERTYLISTVALUE('Codes',$,(${values}),$);
#501=IFCPROPERTYSET('0RKb$w9MP4zhtUpGwp1CMW',#1,'Codes',$,(#500));
#502=IFCRELDEFINESBYPROPERTIES('12_r2anT97wfalc$$ec1C7',#1,$,$,(${targets}),#501);
`),
  ).rejects.toMatchObject({
    code: "unreadable",
    cause: { message: "Too many property assignments" },
  });
});

test("interprets an occupancy code only for spaces linked to its classification", async () => {
  const model = await readHouse(`
#500=IFCPROPERTYSINGLEVALUE('OccupancyType',$,IFCTEXT('0400-21-04'),$);
#501=IFCPROPERTYSET('0RKb$w9MP4zhtUpGwp1CMW',#1,'Pset_SpaceOccupancyRequirements',$,(#500));
#502=IFCRELDEFINESBYPROPERTIES('12_r2anT97wfalc$$ec1C7',#1,$,$,(#85,#135),#501);
#503=IFCCLASSIFICATION($,'v 1.1',$,'RAVA3Pro tilatyypit',$,$,$);
#504=IFCCLASSIFICATIONREFERENCE($,'21-04','Kokoustila | KOKOUS',#503,$,$);
#505=IFCRELASSOCIATESCLASSIFICATION('1QztNxsOTIklrdlN0DxFUh',#1,$,$,(#85),#504);
`);
  expect(model.uses.get(85)).toEqual(["Meeting"]);
  expect(model.uses.get(135)).toEqual(["0400-21-04"]);
  expect(model.properties.get(85)).toMatchObject([{ id: 500, value: "0400-21-04" }]);
});

const measurements = `
#500=IFCQUANTITYAREA('NetFloorArea',$,$,20.00001,$);
#501=IFCELEMENTQUANTITY('0RKb$w9MP4zhtUpGwp1CMW',#1,'Qto_SpaceBaseQuantities',$,$,(#500));
#502=IFCRELDEFINESBYPROPERTIES('12_r2anT97wfalc$$ec1C7',#1,$,$,(#85),#501);
`;

test("rejects a dangling quantity target even alongside a valid space", async () => {
  await expect(readHouse(measurements.replace("(#85)", "(#85,#9999)"))).rejects.toMatchObject({
    code: "unreadable",
  });
});

test("ignores existing non-space quantity targets including a project outside the product index", async () => {
  const model = await readHouse(measurements.replace("(#85)", "(#13,#53,#85)"));
  expect(model.netFloorAreas.get(85)?.[0]?.squareMetres).toBe(20.00001);
  expect(model.netFloorAreas.has(13)).toBe(false);
  expect(model.netFloorAreas.has(53)).toBe(false);
});

test("keeps unrounded project areas, distinguishing missing units from m²", async () => {
  const model = await readHouse(measurements);
  expect(model.netFloorAreas.get(85)?.[0]?.squareMetres).toBe(20.00001);
  const missing = await readHouse(measurements, house.replace("(#15,#16,#17)", "(#15,#17)"));
  expect(missing.netFloorAreas.get(85)?.[0]?.squareMetres).toBeNull();
});

test("does not fall back to project m² for a cyclic explicit area conversion", async () => {
  const model = await readHouse(
    measurements.replace("$,20.00001", "#505,100.") +
      `
#503=IFCDIMENSIONALEXPONENTS(2,0,0,0,0,0,0);
#504=IFCMEASUREWITHUNIT(IFCAREAMEASURE(1.),#505);
#505=IFCCONVERSIONBASEDUNIT(#503,.AREAUNIT.,'custom',#504);
`,
  );
  expect(model.netFloorAreas.get(85)).toMatchObject([
    { value: 100, unit: { id: 505, source: "explicit" }, squareMetres: null },
  ]);
});

test("uses an explicit area conversion factor rather than a unit label", async () => {
  const model = await readHouse(
    measurements.replace("$,20.00001", "#505,100.") +
      `
#503=IFCDIMENSIONALEXPONENTS(2,0,0,0,0,0,0);
#504=IFCMEASUREWITHUNIT(IFCAREAMEASURE(0.09290304),#16);
#505=IFCCONVERSIONBASEDUNIT(#503,.AREAUNIT.,'square foot',#504);
`,
  );
  expect(model.netFloorAreas.get(85)?.[0]?.squareMetres).toBeCloseTo(9.290304, 8);
});
