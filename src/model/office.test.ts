import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { test, expect } from "vite-plus/test";
import key from "../../fixtures/office/expected.json";
import { dispatch, initialView } from "../assistant/dispatch";
import { localIntent } from "../assistant/intent";
import { readIfc } from "./reader";
import { compareStoreys, query } from "./query";

const areaOrNull = (area?: number) => (area === undefined ? null : expect.closeTo(area, 9));

test.runIf(process.env.STRATA_OFFICE === "1")(
  "Nordic office: recorded meeting use and strict net area, by occurrence and storey",
  async () => {
    const bytes = readFileSync(`fixtures/office/${key.file}`);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(key.sha256);
    const model = await readIfc(bytes);
    expect(query(model, {}).ids).toHaveLength(key.spaceCount);
    const classified = query(model, { ifcClass: "IfcSpace", use: "Meeting" });
    expect(new Set(classified.ids)).toEqual(
      new Set([...key.matches, ...key.excludedByArea].map(({ id }) => id)),
    );
    expect(new Set(classified.excluded)).toEqual(new Set(key.excludedByUseIds));
    expect(new Set(classified.unknown)).toEqual(new Set(key.unknownUseIds));
    const manual = query(model, {
      ifcClass: "IfcSpace",
      use: "Meeting",
      minArea: 20,
      group: true,
    });
    const comparison = compareStoreys(model, manual.criteria);
    for (const storeyId of [150076, 150102, 150196]) {
      expect(comparison.levels.find((level) => level.storeyId === storeyId)).toMatchObject({
        matches: 0,
        unassessed: [],
      });
    }
    // Raw IfcRelAggregates #62813, #66476, #71566, #91058, #129424 and #138726.
    const unknownUse = [
      [
        150078,
        [21094, 21077, 21461, 21467, 21469, 21555, 21548, 21579, 21722, 21858, 22455, 22468],
      ],
      [
        150083,
        [
          22595, 22599, 22704, 23709, 23762, 23972, 23973, 24049, 24051, 24091, 24099, 24100, 24212,
          24206, 24224, 24268, 24267, 24270, 24529, 25142, 24539, 24704, 24706, 24708, 24908, 24938,
          24943, 25128,
        ],
      ],
      [150109, [30651, 32231, 40415, 40648, 40774]],
      [150150, [44082, 44125, 44130, 44145, 50580, 50593]],
      [150165, [50702, 50915, 53443, 53495, 54732, 54794]],
      [150174, [55999, 56131, 56487, 58435, 58410, 58443]],
    ] as const;
    for (const [storeyId, ids] of unknownUse) {
      const level = comparison.levels.find((s) => s.storeyId === storeyId);
      expect(new Set(level?.unassessed)).toEqual(new Set(ids.map((id) => ({ id, reason: "use" }))));
    }
    expect(comparison.levels.flatMap((s) => s.unassessed)).toHaveLength(key.unknownUseIds.length);
    expect(comparison.report).toEqual(manual);
    // Level_04 #150165 leads with four spaces in the key; the unassigned bucket never leads.
    expect(comparison.leaders).toEqual([150165]);
    expect(new Set(comparison.levels.flatMap((level) => level.ids))).toEqual(
      new Set(key.matches.map((m) => m.id)),
    );
    for (const level of comparison.levels) {
      const expected = key.groups.find((g) => g.storeyId === level.storeyId);
      expect(new Set(level.ids)).toEqual(
        new Set(key.matches.filter((m) => m.storeyId === level.storeyId).map((m) => m.id)),
      );
      expect(level.missing).toBe(0);
      expect(level.total).toEqual(areaOrNull(expected?.area));
    }
    const answer = dispatch(
      model,
      initialView(),
      localIntent("Which meeting rooms are larger than 20 m² across all storeys?"),
    );
    expect(answer.kind).toBe("report");
    if (answer.kind !== "report") throw new Error(answer.message);
    for (const report of [manual, answer.report]) {
      expect(new Set(report.ids)).toEqual(new Set(key.matches.map((m) => m.id)));
      expect(new Set(report.unknown)).toEqual(new Set(key.unknownUseIds));
      expect(new Set(report.excluded)).toEqual(
        new Set([...key.excludedByUseIds, ...key.excludedByArea.map((item) => item.id)]),
      );
      expect(report.total).toBeCloseTo(key.totalArea, 9);
      expect(report.missing).toBe(0);
      expect(report.groups).toHaveLength(key.groups.length);
      for (const group of key.groups) {
        const actual = report.groups.find((g) => g.storeyId === group.storeyId);
        expect(actual?.total).toBeCloseTo(group.area, 9);
        expect(actual?.count).toBe(group.count);
      }
    }
    for (const item of key.matches) {
      expect(model.objects.get(item.id)?.globalId).toBe(item.globalId);
      expect(model.storeys.get(item.id)).toBe(item.storeyId);
      expect(model.netFloorAreas.get(item.id)).toMatchObject([
        {
          quantityId: item.quantityId,
          setId: item.setId,
          unit: { id: key.areaUnitId },
          squareMetres: expect.closeTo(item.area, 9),
        },
      ]);
    }
  },
  15000,
);
