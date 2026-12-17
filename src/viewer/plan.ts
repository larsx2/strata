import { Box2, Vector2 } from "three";
import type { Appearance } from "../model/contract";
import { areaOf } from "../model/query";
import type { IfcModel } from "../model/reader";
import type { FloorPlan, PlanShape } from "../model/section";
import { areaText, label } from "../ui/record-format";
import { classColor } from "./scene";
import { captureCanvas } from "./capture";

// Draw broad surfaces first, then the cut structure, then fine details like glazing.
const room = { order: 1, color: "#89a6c6", opacity: 0.16, weight: 0.8 };
const slab = { order: 0, color: "#9daec2", opacity: 0.18, weight: 1 };
const wall = { order: 2, color: "#e1e4ea", opacity: 0.86, weight: 1.5 };
const detail = { order: 3, color: "#afc2d5", opacity: 0.38, weight: 1 };

function pen(type: string) {
  if (type === "IfcSpace") return room;
  if (type.startsWith("IfcSlab") || type === "IfcRoof") return slab;
  if (type.startsWith("IfcWall") || type.startsWith("IfcColumn")) return wall;
  return detail;
}

interface Shape {
  id: number;
  style: typeof room;
  bounds: Box2;
  rings: Path2D;
  open: Path2D | undefined;
  proxy: boolean;
  color: string;
  name: string;
  shortName: string | null;
  area: string;
}

function prepare(model: IfcModel, { id, paths }: PlanShape): Shape {
  const item = model.objects.get(id)!;
  const style = pen(item.ifcClass);
  const bounds = new Box2();
  const point = new Vector2();
  const rings = new Path2D();
  let open: Path2D | undefined;
  for (const p of paths) {
    const closed = p.length >= 8 && p[0] === p[p.length - 2] && p[1] === p[p.length - 1];
    // Canvas implicitly closes subpaths for fill and hit testing. Keep broken cuts separate.
    const path = closed ? rings : (open ??= new Path2D());
    for (let i = 0; i < p.length; i += 2) {
      point.set(p[i]!, p[i + 1]!);
      bounds.expandByPoint(point);
      if (i === 0) path.moveTo(point.x, point.y);
      else path.lineTo(point.x, point.y);
    }
    if (closed) path.closePath();
  }
  const area = style === room ? areaOf(model, id) : null;
  return {
    id,
    style,
    bounds,
    rings,
    open,
    proxy: item.ifcClass === "IfcBuildingElementProxy",
    color: classColor(item.ifcClass),
    name: style === room && (item.name || item.longName) ? label(model, id) : "",
    shortName: item.longName || item.name,
    area: area === null ? "" : areaText(area),
  };
}

// Try the centre first, then the arms of L-shaped rooms. Omit text rather than spill
// into another room or put the label in a courtyard. Measurements here are device pixels.
const positions = [0.5, 0.25, 0.75];
function drawLabel(
  ctx: CanvasRenderingContext2D,
  shape: Shape,
  occupied: Box2[],
  scale: number,
  left: number,
  top: number,
  ratio: number,
  family: string,
) {
  const { bounds, rings, area } = shape;
  const width = (bounds.max.x - bounds.min.x) * scale;
  const height = (bounds.max.y - bounds.min.y) * scale;
  if (height < 22 * ratio || width < 24 * ratio) return;
  const titleFont = `550 ${13 * ratio}px ${family}`;
  const areaFont = `450 ${11 * ratio}px ${family}`;
  ctx.font = titleFont;
  let name = shape.name;
  let textWidth = ctx.measureText(name).width;
  if (textWidth + 14 * ratio > width && shape.shortName) {
    name = shape.shortName;
    textWidth = ctx.measureText(name).width;
  }
  if (textWidth + 14 * ratio > width) return;
  ctx.font = areaFont;
  const areaWidth = area ? ctx.measureText(area).width : 0;
  const showArea = area && areaWidth + 14 * ratio <= width && height >= 38 * ratio;
  const dx = Math.max(textWidth, showArea ? areaWidth : 0) / 2 + 7 * ratio;
  const dy = (showArea ? 19 : 11) * ratio;
  const box = new Box2();
  const inside = (x: number, y: number) =>
    ctx.isPointInPath(rings, (x - left) / scale, (y - top) / scale, "evenodd");
  for (const v of positions) {
    for (const u of positions) {
      const x = left + bounds.min.x * scale + width * u;
      const y = top + bounds.min.y * scale + height * v;
      box.min.set(x - dx, y - dy);
      box.max.set(x + dx, y + dy);
      if (
        x < dx ||
        y < dy ||
        x + dx > ctx.canvas.width ||
        y + dy > ctx.canvas.height ||
        !inside(x, y) ||
        !inside(x - dx, y - dy) ||
        !inside(x + dx, y - dy) ||
        !inside(x - dx, y + dy) ||
        !inside(x + dx, y + dy) ||
        occupied.some((other) => box.intersectsBox(other))
      )
        continue;
      occupied.push(box);
      ctx.font = titleFont;
      ctx.fillStyle = "#f0f3f8";
      const baseline = showArea ? y - 7 * ratio : y;
      ctx.strokeText(name, x, baseline);
      ctx.fillText(name, x, baseline);
      if (showArea) {
        ctx.font = areaFont;
        ctx.fillStyle = "#c2d1e4";
        ctx.strokeText(area, x, y + 9 * ratio);
        ctx.fillText(area, x, y + 9 * ratio);
      }
      return;
    }
  }
}

export interface PlanViewport {
  setPlan(plan: FloorPlan): void;
  update(view: Appearance): void;
  fit(): void;
  resize(): void;
  zoom(factor: number): void;
  focus(id: number): boolean;
  capture(): Promise<Blob>;
  dispose(): void;
}

export function createPlanViewport(
  canvas: HTMLCanvasElement,
  model: IfcModel,
  select: (id: number | null) => void,
  context: (id: number, x: number, y: number) => void,
): PlanViewport {
  const ctx = canvas.getContext("2d")!;
  const css = getComputedStyle(canvas);
  const accent = css.getPropertyValue("--accent").trim();
  const family = css.fontFamily;
  const bounds = new Box2();
  const center = new Vector2();
  let shapes: Shape[] = [];
  let view: Appearance | undefined;
  let ratio = 1;
  let scale = 1;
  let framed: Box2 | undefined = bounds;
  let frame = 0;

  function visible({ id }: Shape) {
    return !view?.hidden.has(id) && (!view?.isolated || view.isolated.has(id));
  }

  function paint() {
    const { width, height } = canvas;
    const s = scale * ratio;
    const left = width / 2 - center.x * s;
    const top = height / 2 - center.y * s;
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.setTransform(s, 0, 0, s, left, top);
    ctx.lineJoin = "bevel";
    const labels: Shape[] = [];
    for (const shape of shapes) {
      const { id, style, rings, open, bounds: box } = shape;
      if (
        !visible(shape) ||
        box.max.x * s + left < -3 ||
        box.min.x * s + left > width + 3 ||
        box.max.y * s + top < -3 ||
        box.min.y * s + top > height + 3
      )
        continue;
      const selected = view?.selected === id;
      const matched = view?.highlighted.has(id);
      const emphasized = selected || matched;
      const opacity = view?.dimmed && !emphasized ? 0.24 : 1;
      const normal = view?.colored ? shape.color : style.color;
      const color = selected ? accent : matched ? "#4180ff" : normal;
      ctx.fillStyle = color;
      ctx.globalAlpha = opacity * (emphasized ? (style === room ? 0.34 : 0.85) : style.opacity);
      ctx.fill(rings, "evenodd");
      ctx.globalAlpha = opacity;
      ctx.lineWidth = (selected ? 2.75 : matched ? 2 : style.weight) / scale;
      ctx.strokeStyle = selected ? "#a3f4ff" : matched ? "#78a6ff" : color;
      ctx.stroke(rings);
      if (open) ctx.stroke(open);
      if (shape.name && opacity === 1) labels.push(shape);
    }
    ctx.restore();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 3 * ratio;
    ctx.strokeStyle = "#0a0a0fdd";
    const occupied: Box2[] = [];
    for (const shape of labels) drawLabel(ctx, shape, occupied, s, left, top, ratio, family);
  }

  function render() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      paint();
    });
  }

  function framing(box: Box2) {
    const { clientWidth: w, clientHeight: h } = canvas;
    const width = w - Math.min(128, w * 0.2);
    const height = h - Math.min(176, h * 0.32);
    const fitScale = Math.min(width / (box.max.x - box.min.x), height / (box.max.y - box.min.y));
    return fitScale > 0 && Number.isFinite(fitScale) ? fitScale : 1;
  }

  function frameBox(box: Box2) {
    framed = box;
    box.getCenter(center);
    scale = framing(box) * (box === bounds ? 1 : 0.85);
    render();
  }

  function fit() {
    frameBox(bounds);
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    ratio = Math.min(devicePixelRatio, 2);
    const width = Math.round(w * ratio);
    const height = Math.round(h * ratio);
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    if (framed) frameBox(framed);
    else render();
  }

  function pan(dx: number, dy: number) {
    framed = undefined;
    center.x -= dx / scale;
    center.y -= dy / scale;
    render();
  }

  function zoom(factor: number, x = 0, y = 0) {
    const base = framing(bounds);
    const limit = Math.max(base * 100, 5000, scale);
    const next = Math.max(base / 10, Math.min(limit, scale * factor));
    // Keep the world point under the cursor stationary as the pixel scale changes.
    const shift = 1 / scale - 1 / next;
    center.x += x * shift;
    center.y += y * shift;
    scale = next;
    framed = undefined;
    render();
  }

  function pick(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    const x = center.x + (e.clientX - rect.left - rect.width / 2) / scale;
    const y = center.y + (e.clientY - rect.top - rect.height / 2) / scale;
    const tolerance = 3 / scale;
    ctx.lineWidth = 2 * tolerance;
    // Reverse painter's order gives walls and thin fittings priority over room volumes.
    for (let i = shapes.length - 1; i >= 0; i--) {
      const shape = shapes[i]!;
      const { bounds: box, rings, open } = shape;
      if (
        !visible(shape) ||
        x < box.min.x - tolerance ||
        x > box.max.x + tolerance ||
        y < box.min.y - tolerance ||
        y > box.max.y + tolerance
      )
        continue;
      if (
        ctx.isPointInPath(rings, x, y, "evenodd") ||
        ctx.isPointInStroke(rings, x, y) ||
        (open && ctx.isPointInStroke(open, x, y))
      )
        return shape.id;
    }
    return null;
  }

  const events = new AbortController();
  const options = { signal: events.signal };
  let start: PointerEvent | undefined;
  let dragged = false;
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), options);
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isPrimary) return;
      canvas.setPointerCapture(e.pointerId);
      start = e;
      dragged = false;
    },
    options,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (start?.pointerId !== e.pointerId) return;
      const dx = e.clientX - start.clientX;
      const dy = e.clientY - start.clientY;
      if (!dragged && Math.hypot(dx, dy) <= 4) return;
      dragged = true;
      start = e;
      pan(dx, dy);
    },
    options,
  );
  canvas.addEventListener(
    "lostpointercapture",
    (e) => {
      if (start?.pointerId === e.pointerId) start = undefined;
    },
    options,
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (start?.pointerId !== e.pointerId) return;
      const secondary = start.button === 2 || start.ctrlKey;
      start = undefined;
      if (dragged || e.button === 1) return;
      const id = pick(e);
      if (!secondary) select(id);
      else if (id !== null) context(id, e.clientX, e.clientY);
    },
    options,
  );
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
      zoom(
        Math.exp(-e.deltaY * unit * 0.002),
        e.offsetX - canvas.clientWidth / 2,
        e.offsetY - canvas.clientHeight / 2,
      );
    },
    { ...options, passive: false },
  );
  canvas.addEventListener(
    "keydown",
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      const key = e.key.toLowerCase();
      if (key === "arrowleft") pan(40, 0);
      else if (key === "arrowright") pan(-40, 0);
      else if (key === "arrowup") pan(0, 40);
      else if (key === "arrowdown") pan(0, -40);
      else return;
      e.preventDefault();
    },
    options,
  );
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  return {
    fit,
    resize,
    zoom,
    setPlan(plan: FloorPlan) {
      shapes = plan.shapes.map((shape) => prepare(model, shape));
      shapes.sort((a, b) => a.style.order - b.style.order);
      bounds.makeEmpty();
      // As in 3D, don't let a remote survey marker shrink the building to a dot.
      for (const shape of shapes) if (!shape.proxy) bounds.union(shape.bounds);
      if (bounds.isEmpty()) {
        for (const shape of shapes) bounds.union(shape.bounds);
      }
      fit();
    },
    update(next: Appearance) {
      view = next;
      render();
    },
    focus(id: number) {
      const shape = shapes.find((item) => item.id === id && visible(item));
      if (!shape) return false;
      frameBox(shape.bounds);
      return true;
    },
    capture() {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
        paint();
      }
      return captureCanvas(canvas);
    },
    dispose() {
      events.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
      shapes = [];
    },
  };
}
