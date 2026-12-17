import { Vector3, type OrthographicCamera } from "three";

const corners = Array.from({ length: 8 }, () => new Vector3());

export function positionDimensions(
  svg: SVGSVGElement,
  { center, spans }: { center: Vector3; spans: Vector3 },
  camera: OrthographicCamera,
  offset: Vector3,
) {
  const width = svg.clientWidth;
  const height = svg.clientHeight;
  // Each bit selects one end of the box along X, Y or Z.
  for (const [i, point] of corners.entries()) {
    point.set(i & 1 ? 0.5 : -0.5, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5);
    point.multiply(spans).add(center).add(offset).project(camera);
    point.x = ((1 + point.x) * width) / 2;
    point.y = ((1 - point.y) * height) / 2;
  }

  const origin = corners[0]!;
  for (let axis = 0; axis < 3; axis++) {
    const bit = 1 << axis;
    const group = svg.children[axis]!;
    const end = corners[bit]!;
    const dx = end.x - origin.x;
    const dy = end.y - origin.y;
    const length = Math.hypot(dx, dy);
    if (length < 2) {
      group.setAttribute("visibility", "hidden");
      continue;
    }
    group.removeAttribute("visibility");
    // Keep text upright. Prefer the bottom edges for W/L and the left edge for H.
    const direction = (Math.abs(dx) < 0.001 ? dy > 0 : dx < 0) ? -1 : 1;
    const ux = (dx * direction) / length;
    const uy = (dy * direction) / length;
    let side = axis === 1 && uy < 0 ? -1 : 1;
    let low = Infinity;
    let high = -Infinity;
    let first = origin;
    let last = origin;
    // The two extreme parallel edges lie on the projected silhouette.
    for (const [i, point] of corners.entries()) {
      if (i & bit) continue;
      const distance = point.y * ux - point.x * uy;
      if (distance < low) {
        low = distance;
        first = point;
      }
      if (distance > high) {
        high = distance;
        last = point;
      }
    }
    let x = 0;
    let y = 0;
    for (let attempt = 0; attempt < 2; attempt++) {
      const start = side > 0 ? last : first;
      x = start.x + dx / 2;
      y = start.y + dy / 2;
      const labelX = x - side * uy * 28;
      const labelY = y + side * ux * 28;
      if (attempt || (labelX > 36 && labelX < width - 36 && labelY > 18 && labelY < height - 18))
        break;
      side = -side;
    }
    group.setAttribute("transform", `matrix(${ux} ${uy} ${-uy} ${ux} ${x} ${y})`);
    const half = length / 2;
    const line = side * 15;
    group.children[0]!.setAttribute(
      "d",
      `M${-half} ${side * 4}V${side * 20}M${half} ${side * 4}V${side * 20}M${-half} ${line}H${half}`,
    );
    group.children[1]!.setAttribute("y", String(side * 28));
  }
}
