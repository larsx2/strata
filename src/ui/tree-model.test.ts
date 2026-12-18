import { expect, test } from "vite-plus/test";
import type { IfcIdentity } from "../model/reader";
import { hierarchy, matchingBranches, visibleRows } from "./tree-model";

function object(id: number, ifcClass: string, name: string | null = null): IfcIdentity {
  return { id, ifcClass, name, globalId: null };
}

test("unassigned, cyclic and dangling branches remain reachable once, including their descendants", () => {
  const objects = new Map([1, 2, 3, 4, 5, 6].map((id) => [id, object(id, "IfcFurniture")]));
  const tree = hierarchy({
    objects,
    elevations: new Map(),
    enclosing: new Map([
      [1, 2],
      [2, 3],
      [3, 2],
      [4, 4],
      [5, 99],
    ]),
  });
  const rows = visibleRows(tree, tree.branches);
  expect(rows[0]?.item).toBeNull();
  expect(
    rows
      .slice(1)
      .map((row) => row.item!.id)
      .toSorted((a, b) => a - b),
  ).toEqual([1, 2, 3, 4, 5, 6]);
  expect(tree.byId.get(1)?.parent?.item?.id).toBe(2);
  expect(visibleRows(tree, new Set())).toEqual([rows[0]]);
});

test("search keeps only the matching occurrence and its actual ancestors across repeated names", () => {
  const objects = [
    object(301, "IfcFurniture", "Desk"),
    object(302, "IfcFurniture", "Desk"),
    { ...object(101, "IfcSpace", "A101"), longName: "Reading room" },
    object(30, "IfcBuildingStorey"),
    object(20, "IfcBuilding"),
  ];
  const tree = hierarchy({
    objects: new Map(objects.map((item) => [item.id, item])),
    elevations: new Map(),
    enclosing: new Map([
      [302, 101],
      [101, 30],
      [30, 20],
    ]),
  });
  const ids = (matches: number[]) =>
    visibleRows(tree, tree.branches, matchingBranches(tree, matches)).map((row) => row.item?.id);
  expect(ids([302])).toEqual([20, 30, 101, 302]);
  expect(ids([101])).toEqual([20, 30, 101]);
  expect(ids([301, 302])).toEqual([20, 30, 101, 302, undefined, 301]);
  expect(ids([])).toEqual([]);
});
