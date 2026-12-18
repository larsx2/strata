import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Appearance } from "../model/contract";
import type { Drawing } from "../model/drawing.worker";
import { buildScene } from "./scene";
import { captureCanvas } from "./capture";

export { classColor } from "./scene";

export interface Viewport {
  fit(): void;
  resize(): void;
  zoom(factor: number): void;
  update(appearance: Appearance, exploded: boolean): void;
  complete(drawing: Drawing): void;
  focus(id: number): boolean;
  capture(): Promise<Blob>;
  dispose(): void;
}

export function createViewport(
  canvas: HTMLCanvasElement,
  drawing: Drawing,
  select: (id: number | null) => void,
  context: (id: number, x: number, y: number) => void,
  annotate: (camera: T.OrthographicCamera, offset: T.Vector3) => void,
): Viewport {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const surface = canvas.parentElement!;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const accent = getComputedStyle(canvas).getPropertyValue("--accent").trim();
  let model = buildScene(drawing, accent);
  let waiting = new Set(drawing.pending.map(({ id }) => id));
  const { promise: completed, resolve: finish } = Promise.withResolvers<void>();
  if (!waiting.size) finish();
  let fitted = true;
  const camera = new T.OrthographicCamera();
  const controls = new OrbitControls(camera, canvas);
  controls.listenToKeyEvents(canvas);
  controls.minZoom = 0.05;
  const light = new T.DirectionalLight(0xfff7ed, 2.1);
  light.position.set(-5, 10, 4);
  const sky = new T.HemisphereLight(0xf6faff, 0x989eb1, 1.8);
  model.scene.add(light, sky);
  let radius = 1;
  let frame = 0;
  let appearance: Appearance | undefined;
  let fromBelow = false;
  let progress = 0;
  let targetSpread = 0;
  let floors = 0;
  let targetFloors = 0;
  let lastTime = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let glide: ((time: number) => boolean) | undefined;
  let pendingFocus: number | undefined;
  let resizeMotion: Animation | undefined;
  function cancelFocus() {
    glide = undefined;
    pendingFocus = undefined;
  }
  function interrupt() {
    fitted = false;
    cancelFocus();
    resizeMotion?.cancel();
  }
  const ease = (t: number) => t * t * (3 - 2 * t);
  const moving = () => progress !== targetSpread || floors !== targetFloors;
  function paint() {
    renderer.render(model.scene, camera);
    annotate(camera, model.selectionOffset);
  }
  // Coalesce camera events, visibility changes and focus into one paint.
  function render() {
    if (frame) return;
    frame = requestAnimationFrame((time) => {
      frame = 0;
      const below = camera.position.y < controls.target.y;
      const animating = moving();
      const refit = floors !== targetFloors;
      if (animating) {
        const delta = reduced.matches ? 1 : Math.max(0, time - lastTime) / 560;
        lastTime = time;
        progress = T.MathUtils.clamp(progress + Math.sign(targetSpread - progress) * delta, 0, 1);
        floors = T.MathUtils.clamp(floors + Math.sign(targetFloors - floors) * delta, 0, 1);
      }
      if (appearance && (animating || (appearance.cutaway && below !== fromBelow)))
        model.update(appearance, below, ease(progress), ease(floors));
      fromBelow = below;
      if (refit) frameBuilding();
      if (animating) project();
      if (pendingFocus !== undefined && !moving()) focus(pendingFocus);
      if (glide?.(time)) glide = undefined;
      paint();
      if (moving() || glide) render();
    });
  }
  let focusScale = 1;
  let previousFrame: DOMRect | undefined;
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    // Reserve room for dimension labels above the bottom controls on short canvases.
    const scaleForLabels = T.MathUtils.clamp((h - 188) / (0.71 * Math.min(w, h)), 0.65, 1);
    if (!fitted && appearance?.selected != null) camera.zoom *= scaleForLabels / focusScale;
    focusScale = scaleForLabels;
    const ratio = renderer.getPixelRatio();
    const previous = previousFrame;
    const current = surface.parentElement!.getBoundingClientRect();
    previousFrame = current;
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) {
      renderer.setSize(w, h, false);
      project();
      // The left drawer moves the viewport origin as well as changing its width.
      // Include any unfinished transform when the user reverses mid-transition.
      if (previous && appearance && !reduced.matches) {
        const currentTransform = getComputedStyle(surface).transform;
        const transform = new DOMMatrixReadOnly(
          currentTransform === "none" ? undefined : currentTransform,
        );
        const dx =
          previous.left - current.left + (previous.width - current.width) / 2 + transform.e;
        const dy =
          previous.top - current.top + (previous.height - current.height) / 2 + transform.f;
        const scale = (transform.a * Math.min(previous.width, previous.height)) / Math.min(w, h);
        resizeMotion?.cancel();
        resizeMotion = surface.animate(
          [{ transform: `translate(${dx}px, ${dy}px) scale(${scale})` }, { transform: "none" }],
          { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
      }
      paint();
      return;
    }
    project();
    render();
  }
  function project() {
    const scale =
      (radius * 1.04 * (1 + ease(progress))) /
      Math.max(1, Math.min(canvas.clientWidth, canvas.clientHeight));
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    camera.left = -w * scale;
    camera.right = w * scale;
    camera.top = h * scale;
    camera.bottom = -h * scale;
    camera.updateProjectionMatrix();
  }
  const size = new T.Vector3();
  function frameBuilding() {
    fitted = true;
    radius = model.bounds.getSize(size).length() / 2 || 1;
    model.bounds.getCenter(controls.target);
    camera.position
      .set(0.85, 1.38, 1.1)
      .multiplyScalar(radius * 2)
      .add(controls.target);
    camera.near = 0.001 * radius;
    camera.far = 12 * radius;
    camera.zoom = 1;
    controls.maxZoom = 50;
    controls.update();
  }
  function fit() {
    interrupt();
    frameBuilding();
    resize();
  }
  function focus(id: number) {
    cancelFocus();
    if (moving()) {
      pendingFocus = id;
      return true;
    }
    const bounds = model.boundsFor(id);
    if (!bounds) {
      if (waiting.has(id)) pendingFocus = id;
      return false;
    }
    fitted = false;
    const center = bounds.getCenter(new T.Vector3());
    const extent = bounds.getSize(new T.Vector3()).length() / 2;
    const target = extent ? (0.74 * radius * (1 + ease(progress))) / extent : 1;
    const start = performance.now();
    const origin = controls.target.clone();
    const offset = camera.position.clone().sub(origin);
    const initialZoom = camera.zoom / focusScale;
    controls.maxZoom = Math.max(50, target * 2);
    glide = (time) => {
      const t = reduced.matches ? 1 : T.MathUtils.clamp((time - start) / 440, 0, 1);
      const eased = 1 - (1 - t) ** 3;
      // Interpolate visible extent rather than zoom so distant parts stay in frame.
      camera.zoom = focusScale / T.MathUtils.lerp(1 / initialZoom, 1 / target, eased);
      controls.target.lerpVectors(origin, center, eased);
      camera.position.copy(controls.target).add(offset);
      camera.updateProjectionMatrix();
      controls.update();
      return t === 1;
    };
    render();
    return true;
  }
  function zoom(factor: number) {
    interrupt();
    camera.zoom = T.MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom);
    camera.updateProjectionMatrix();
    render();
  }
  const events = new AbortController();
  const options = { signal: events.signal };
  let start: PointerEvent | undefined;
  canvas.addEventListener("wheel", interrupt, options);
  canvas.addEventListener("keydown", interrupt, options);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), options);
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      interrupt();
      start = e.isPrimary && (e.button === 0 || e.button === 2) ? e : undefined;
    },
    options,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (start && Math.hypot(start.clientX - e.clientX, start.clientY - e.clientY) > 4)
        start = undefined;
    },
    options,
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (start?.pointerId !== e.pointerId) return;
      const secondary = start.button === 2 || start.ctrlKey;
      start = undefined;
      const box = canvas.getBoundingClientRect();
      const pointer = new T.Vector2(
        (2 * (e.clientX - box.left)) / box.width - 1,
        1 - (2 * (e.clientY - box.top)) / box.height,
      );
      const ray = new T.Raycaster();
      ray.near = camera.near;
      ray.far = camera.far;
      camera.updateMatrixWorld();
      ray.setFromCamera(pointer, camera);
      const id = model.pick(ray);
      if (!secondary) select(id);
      else if (id !== null) context(id, e.clientX, e.clientY);
    },
    options,
  );
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  fit();
  controls.addEventListener("change", render);
  return {
    fit,
    resize,
    zoom,
    focus,
    async capture() {
      await completed;
      // WebGL discards its drawing buffer after compositing. Copy it in the same frame.
      renderer.render(model.scene, camera);
      return captureCanvas(canvas);
    },
    update(next, exploded) {
      if (appearance?.selected !== next.selected) cancelFocus();
      appearance = next;
      if (targetSpread !== Number(exploded) || targetFloors !== Number(next.separated)) {
        interrupt();
        targetSpread = Number(exploded);
        targetFloors = Number(next.separated);
        lastTime = performance.now();
      }
      model.update(next, fromBelow, ease(progress), ease(floors));
      render();
    },
    complete(next) {
      if (!waiting.size || next.pending.length) return;
      waiting = new Set();
      const partial = model;
      model = buildScene(next, accent);
      model.scene.add(light, sky);
      partial.dispose();
      if (appearance) model.update(appearance, fromBelow, ease(progress), ease(floors));
      if (fitted) {
        frameBuilding();
        project();
      }
      render();
      finish();
    },
    dispose() {
      interrupt();
      events.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
      controls.removeEventListener("change", render);
      controls.dispose();
      model.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
