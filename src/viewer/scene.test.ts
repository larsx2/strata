import * as T from "three";
import { expect, test } from "vite-plus/test";
import type { Appearance } from "../model/contract";
import type { Drawing } from "../model/drawing.worker";
import { buildScene, classColor } from "./scene";

const initial: Appearance = {
  hidden: new Set(),
  isolated: null,
  highlighted: new Set(),
  selected: null,
  cutaway: true,
  dimmed: false,
  colored: false,
  separated: false,
};

function windows(copies = 0) {
  // One shape used for both windows, a second pane and a space behind the first window.
  const vertices = new Float32Array([-1, -1, 0, 0, 0, 1, 1, -1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1]);
  const buffers = new Map([[1, { vertices, indices: new Uint32Array([0, 1, 2]) }]]);
  const parts: Drawing["parts"] = [];
  function place(id: number, x: number, y: number, z: number) {
    const matrix = new T.Matrix4().makeTranslation(x, y, z).toArray();
    parts.push({ id, geometry: 1, matrix, layer: id === 3 ? "space" : "physical" });
  }
  place(1, 0, 0, 1);
  place(2, 0, 4, 1);
  place(2, 2, 4, 1);
  place(3, 0, 0, 0);
  for (let i = 0; i < copies; i++) place(i + 5, i + 10, 0, 0);
  const model = {
    objects: new Map(
      Array.from({ length: copies + 4 }, (_, i) => i + 1).map((id) => [
        id,
        { id, ifcClass: id === 3 ? "IfcSpace" : "IfcWindow", name: null, globalId: null },
      ]),
    ),
    storeys: new Map([
      [1, 90],
      [2, 80],
    ]),
    elevations: new Map([
      [80, 4],
      [90, 0],
    ]),
  };
  const scene = buildScene({ parts, buffers, model }, "#34defc");
  function pick(y: number) {
    return scene.pick(new T.Raycaster(new T.Vector3(0, y, 10), new T.Vector3(0, 0, -1)));
  }
  return { scene, parts, pick };
}

test("hidden and isolated-out matches cannot be picked in either view", () => {
  const { scene, pick } = windows();
  scene.update(initial);
  expect(pick(0)).toBe(3);
  scene.update({ ...initial, cutaway: false, highlighted: new Set([3]) });
  expect(pick(0)).toBe(1);
  scene.update({ ...initial, hidden: new Set([3]), selected: 3 });
  expect(pick(0)).toBe(1);
  expect(scene.boundsFor(3)).toBeNull();
  scene.update({ ...initial, isolated: new Set([2]), highlighted: new Set([1, 3]) });
  expect(pick(0)).toBeNull();
  expect(pick(4)).toBe(2);
  expect(scene.boundsFor(4)).toBeNull();
  scene.dispose();
});

test("only visible selections dim their neighbors and clearing restores query and class colors", () => {
  const { scene } = windows();
  const view = { ...initial, cutaway: false, colored: true, highlighted: new Set([2]) };
  function surfaces() {
    const visible: [string, number][] = [];
    scene.scene.traverseVisible((part) => {
      if (part instanceof T.Mesh && part.material instanceof T.MeshLambertMaterial)
        visible.push([`#${part.material.color.getHexString()}`, part.material.opacity]);
    });
    return visible;
  }
  scene.update(view);
  const before = surfaces();
  scene.update({ ...view, selected: 1 });
  const focused = surfaces();
  expect(focused[0]![0]).toBe("#34defc");
  expect(focused[1]![1]).toBeLessThan(before[1]![1]);
  scene.update({ ...view, selected: 2 }, false, 1);
  expect(surfaces()[0]![1]).toBeLessThan(before[0]![1]);
  scene.update({ ...view, selected: 4 });
  expect(surfaces()).toEqual(before);
  scene.update({ ...view, selected: 1, hidden: new Set([1]) });
  expect(surfaces()).toEqual(before.slice(1));
  scene.update({ ...view, selected: 1, isolated: new Set([2]) });
  expect(surfaces()).toEqual(before.slice(1));
  scene.update(view);
  expect(surfaces()).toEqual(before);
  scene.dispose();
});

test("picks and focus follow separated panes without moving source data", () => {
  const { scene, parts, pick } = windows();
  const original = parts.map((part) => [...part.matrix]);
  scene.update(initial);
  const building = scene.bounds.clone();
  expect(pick(4)).toBe(2);
  scene.update({ ...initial, separated: true, selected: 2 });
  const center = scene.boundsFor(2)!.getCenter(new T.Vector3());
  expect(center.x).toBe(1);
  expect(center.y).toBeGreaterThan(4);
  expect(pick(center.y)).toBe(2);
  expect(pick(0)).toBe(3);
  expect(scene.boundsFor(1)!.getCenter(new T.Vector3()).y).toBe(0);
  expect(parts.map((part) => part.matrix)).toEqual(original);
  scene.update({ ...initial, separated: true, colored: true });
  expect(pick(center.y)).toBe(2);
  const halfway = (4 + center.y) / 2;
  scene.update(initial, false, 0, 0.5);
  expect(pick(halfway)).toBe(2);
  scene.update({ ...initial, separated: true }, false, 0, 0.5);
  expect(scene.boundsFor(2)!.getCenter(new T.Vector3()).y).toBeCloseTo(halfway);
  scene.update(initial);
  expect(scene.bounds).toEqual(building);
  expect(pick(4)).toBe(2);
  expect(pick(center.y)).toBeNull();
  scene.dispose();
});

test("explosion keeps each occurrence together, pickable and reversible", () => {
  const { scene, parts } = windows();
  const original = parts.map((part) => [...part.matrix]);
  scene.update(initial);
  const start = scene.boundsFor(2)!;
  scene.update(initial, false, 1);
  const end = scene.boundsFor(2)!;
  expect(end.min.y).toBeGreaterThan(start.min.y);
  expect(end.max.x - end.min.x).toBeCloseTo(start.max.x - start.min.x);
  const center = end.getCenter(new T.Vector3());
  const ray = new T.Raycaster(new T.Vector3(center.x - 1, center.y, 10), new T.Vector3(0, 0, -1));
  expect(scene.pick(ray)).toBe(2);
  scene.update(initial, false, 0.5);
  expect(scene.boundsFor(2)!.min.y).toBeCloseTo((start.min.y + end.min.y) / 2);
  scene.update(initial);
  expect(scene.boundsFor(2)).toEqual(start);
  expect(parts.map((part) => part.matrix)).toEqual(original);
  scene.dispose();
});

test("repeated surfaces keep individual visibility, emphasis and class colors", () => {
  const { scene, pick } = windows(2_100);
  const view = { ...initial, cutaway: false, colored: true, separated: true };
  scene.update({ ...view, selected: 1, highlighted: new Set([1, 2]) });
  const y = scene.boundsFor(2)!.getCenter(new T.Vector3()).y;
  function surfaceColors(height: number) {
    const ray = new T.Raycaster(new T.Vector3(0, height, 10), new T.Vector3(0, 0, -1));
    const colors: string[] = [];
    scene.scene.traverseVisible((part) => {
      if (!(part instanceof T.Mesh && part.material instanceof T.MeshLambertMaterial)) return;
      if (ray.intersectObject(part, false).length) {
        colors.push(`#${part.material.color.getHexString()}`);
      }
    });
    return colors;
  }
  expect(surfaceColors(0)).toEqual(["#34defc"]);
  expect(surfaceColors(y)).toEqual([classColor("IfcWindow")]);
  scene.update({ ...view, highlighted: new Set([1, 2]) });
  expect(surfaceColors(y)).toEqual(["#4180ff"]);
  scene.update({ ...view, hidden: new Set([1]) });
  expect(surfaceColors(0)).toEqual([]);
  expect(surfaceColors(y)).toEqual([classColor("IfcWindow")]);
  expect(pick(y)).toBe(2);
  scene.dispose();
});
