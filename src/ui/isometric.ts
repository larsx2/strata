import { Box3, Matrix4, Triangle, Vector3 } from "three";
import type { Drawing } from "../model/drawing.worker";

const faceLimit = 2048;
const eye = new Vector3(1, 1, 1);
const light = new Vector3(0.1, 1, 0.55).normalize();

// Equal foreshortening on all three world axes, with Y pointing up in the viewer.
function project(point: Vector3) {
  const { x, y, z } = point;
  return point.set(Math.sqrt(3) * (x - z), x + z - 2 * y, x + y + z);
}

function measure(selected: Drawing["parts"], buffers: Drawing["buffers"]) {
  const placement = new Matrix4();
  const world = new Box3();
  const point = new Vector3();
  let triangles = 0;
  // Measure every placed vertex, even when the illustration needs sampling.
  for (const part of selected) {
    const { vertices, indices } = buffers.get(part.geometry)!;
    placement.fromArray(part.matrix);
    for (let i = 0; i < vertices.length; i += 6) {
      world.expandByPoint(point.fromArray(vertices, i).applyMatrix4(placement));
    }
    triangles += indices.length / 3;
  }
  if (!triangles || world.isEmpty()) return null;

  return { world, triangles };
}

export function worldSpans({ parts, buffers }: Drawing, id: number) {
  return measure(
    parts.filter((part) => part.id === id),
    buffers,
  )?.world.getSize(new Vector3());
}

export function isometric({ parts, buffers }: Drawing, id: number) {
  const selected = parts.filter((part) => part.id === id);
  const measured = measure(selected, buffers);
  if (!measured) return null;
  const { world, triangles } = measured;
  const placement = new Matrix4();
  const point = new Vector3();
  const center = world.getCenter(new Vector3());
  const frame = new Box3();
  const { a, b, c } = new Triangle();
  const normal = new Vector3();
  const faces = [];
  const step = Math.max(1, triangles / faceLimit);
  let cursor = 0;
  for (const part of selected) {
    const { vertices, indices } = buffers.get(part.geometry)!;
    placement.fromArray(part.matrix);
    const count = indices.length / 3;
    for (; cursor < count && faces.length < faceLimit; cursor += step) {
      const i = Math.floor(cursor) * 3;
      a.fromArray(vertices, indices[i]! * 6)
        .applyMatrix4(placement)
        .sub(center);
      b.fromArray(vertices, indices[i + 1]! * 6)
        .applyMatrix4(placement)
        .sub(center);
      c.fromArray(vertices, indices[i + 2]! * 6)
        .applyMatrix4(placement)
        .sub(center);
      Triangle.getNormal(a, b, c, normal);
      if (normal.dot(eye) < 0) normal.negate();
      const tone = Math.round(34 + 46 * normal.dot(light));
      frame.expandByPoint(project(a)).expandByPoint(project(b)).expandByPoint(project(c));
      faces.push({
        depth: a.z + b.z + c.z,
        fill: `hsl(190 72% ${tone}%)`,
        path: `M${a.x} ${a.y}L${b.x} ${b.y} ${c.x} ${c.y}Z`,
      });
    }
    cursor -= count;
  }
  const size = frame.getSize(point);
  // Keep a valid viewBox for a planar face seen edge-on.
  const padding = Math.max(size.x, size.y) * 0.01;
  if (!Number.isFinite(padding) || padding === 0) return null;
  frame.expandByScalar(padding).getSize(size);
  return {
    faces: faces.toSorted((left, right) => left.depth - right.depth),
    viewBox: `${frame.min.x} ${frame.min.y} ${size.x} ${size.y}`,
    center,
    spans: world.getSize(new Vector3()),
    sampled: step > 1,
  };
}
