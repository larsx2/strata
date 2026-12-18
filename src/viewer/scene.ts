import * as T from "three";
import type { Appearance } from "../model/contract";
import type { Drawing } from "../model/drawing.worker";

type SceneDrawing = Pick<Drawing, "parts" | "buffers"> & {
  model: Pick<Drawing["model"], "objects" | "storeys" | "elevations">;
};

// Keep broad surfaces quiet, small fittings warm and cyan reserved for selection.
const classPalette: Record<string, string> = {
  IfcSlab: "#768fb4",
  IfcRoof: "#596985",
  IfcWall: "#ded7c9",
  IfcWallStandardCase: "#c6bcaa",
  IfcCovering: "#b4c8cf",
  IfcColumn: "#ae8c82",
  IfcBeam: "#958899",
  IfcMember: "#7d8299",
  IfcPlate: "#86adad",
  IfcWindow: "#96c9ed",
  IfcCurtainWall: "#509d9e",
  IfcDoor: "#d5b27b",
  IfcFurniture: "#ed936c",
  IfcFurnishingElement: "#cb846f",
  IfcSystemFurnitureElement: "#dc9e91",
  IfcChimney: "#a75f54",
  IfcBuildingElementProxy: "#829e91",
  IfcSpace: "#b7a5db",
};

export function classColor(ifcClass: string): string {
  const color = classPalette[ifcClass];
  if (color) return color;
  // Less common classes retain a stable hue between files.
  let hue = 0;
  for (let i = 0; i < ifcClass.length; i++) hue = (31 * hue + ifcClass.charCodeAt(i)) % 3600;
  return `#${new T.Color().setHSL(hue / 3600, 0.24, 0.64, T.SRGBColorSpace).getHexString()}`;
}

export function buildScene({ parts, buffers, model }: SceneDrawing, accent: string) {
  const scene = new T.Scene();
  scene.matrixAutoUpdate = false;
  const solid = new T.MeshLambertMaterial({ color: 0xd3d6d9, side: T.DoubleSide });
  const room = new T.MeshLambertMaterial({
    color: 0x7889a1,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  // In cutaway, the enclosing wall must not write depth over the interior.
  const wall = solid.clone();
  wall.transparent = true;
  wall.depthWrite = false;
  wall.opacity = 0.23;
  wall.side = T.FrontSide;
  const dim = new T.MeshLambertMaterial({
    color: 0x91a6bc,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  });
  // Draw emphasis over obstructions, after the other translucent surfaces.
  const selected = dim.clone();
  selected.depthTest = false;
  selected.opacity = 0.84;
  selected.color.set(accent);
  const match = selected.clone();
  match.opacity = 0.58;
  match.color.set(0x4180ff);
  // Closed spaces need one layer of tint, not both the near and far faces.
  const selectedRoom = selected.clone();
  selectedRoom.side = T.FrontSide;
  selectedRoom.opacity = 0.48;
  const matchedRoom = match.clone();
  matchedRoom.side = T.FrontSide;
  matchedRoom.opacity = 0.36;
  const ink = new T.LineBasicMaterial({ color: 0x313741 });
  const contour = new T.LineBasicMaterial({ color: 0xb9dfef });
  const outline = new T.LineBasicMaterial({ color: 0xa3f4ff, transparent: true, depthTest: false });
  const colors = new Map<string, T.MeshLambertMaterial>();

  // EdgesGeometry hashes every triangle and adds a draw call per occurrence.
  // Keep the drafting treatment for small models, but bound that cost on large exports.
  let triangles = 0;
  for (const data of buffers.values()) triangles += data.indices.length / 3;
  const drawEdges = parts.length <= 2_000 && triangles <= 100_000;
  const shapes = new Map<number, { surface: T.BufferGeometry; edges: T.EdgesGeometry | null }>();
  for (const [id, data] of buffers) {
    const surface = new T.BufferGeometry();
    const interleaved = new T.InterleavedBuffer(data.vertices, 6);
    surface.setAttribute("position", new T.InterleavedBufferAttribute(interleaved, 3, 0));
    surface.setAttribute("normal", new T.InterleavedBufferAttribute(interleaved, 3, 3));
    surface.setIndex(new T.BufferAttribute(data.indices, 1));
    shapes.set(id, { surface, edges: drawEdges ? new T.EdgesGeometry(surface, 25) : null });
  }

  // On large exports a single façade detail can occur thousands of times. Instance
  // its surfaces for drawing, but keep occurrence meshes for picking and focus.
  const batches = new Map<number, T.InstancedMesh<T.BufferGeometry, T.MeshLambertMaterial>>();
  const individual = new T.Group();
  if (!drawEdges) {
    const counts = new Map<number, number>();
    for (const { layer, geometry } of parts) {
      if (layer !== "space") counts.set(geometry, (counts.get(geometry) ?? 0) + 1);
    }
    for (const [geometry, count] of counts) {
      if (count < 2) continue;
      const batch = new T.InstancedMesh(shapes.get(geometry)!.surface, solid, count);
      batches.set(geometry, batch);
      scene.add(batch);
    }
    scene.add(individual);
  }

  const bounds = new T.Box3();
  const onlyProxies = parts.every((part) => part.layer === "proxy");
  const ids = new Map<T.Object3D, number>();
  const meshes = parts.map(({ geometry, id, matrix, layer }) => {
    const shape = shapes.get(geometry)!;
    const mesh = new T.Mesh(shape.surface, solid);
    const edges = shape.edges && new T.LineSegments(shape.edges, ink);
    if (edges) {
      edges.matrixAutoUpdate = false;
      mesh.add(edges);
    }
    mesh.matrixAutoUpdate = false;
    mesh.matrix.fromArray(matrix);
    mesh.updateMatrixWorld(true);
    let batch = layer === "space" ? undefined : batches.get(geometry);
    // A reflected placement needs its own winding order.
    if (batch && mesh.matrix.determinant() < 0) batch = undefined;
    if (!batch) scene.add(mesh);
    ids.set(mesh, id);
    // Survey markers may sit kilometres from the actual building.
    const frame = layer !== "proxy" || onlyProxies;
    if (frame) bounds.expandByObject(mesh);
    return { mesh, edges, layer, id, matrix, batch, frame, remote: false };
  });
  const hasInterior = meshes.some((p) => p.layer !== "roof" && p.layer !== "proxy");
  const hasRooms = meshes.some((p) => p.layer === "space");
  const proxyBounds = new T.Box3();
  for (const part of meshes) {
    if (!part.frame) part.remote = !bounds.intersectsBox(proxyBounds.setFromObject(part.mesh));
  }

  const size = bounds.getSize(new T.Vector3());
  const center = bounds.getCenter(new T.Vector3());
  const levels = [...model.elevations].toSorted(([a, y], [b, z]) => y - z || a - b);
  const gap = Math.max(size.y / Math.max(1, levels.length), 0.55 * Math.max(size.x, size.z));
  const offsets = new Map(levels.map(([id], index) => [id, index * gap]));
  const spaces: T.Mesh[] = [];
  const physical: T.Mesh[] = [];
  let separation = 0;
  const selectionOffset = new T.Vector3();
  let lastSelection: number | null = null;
  let hasGeometry = false;
  let cutaway = true;

  let spread = 0;
  const displacement = new Map<number, T.Vector3>();
  function prepareExplosion() {
    // Translate the entire occurrence, not individual triangles or shared geometry.
    const boxes = new Map<number, T.Box3>();
    // Use IFC placements even when the floors were already separated.
    const placement = new T.Matrix4();
    const part = new T.Box3();
    for (const { id, mesh, remote, matrix } of meshes) {
      if (remote) continue;
      const box = boxes.get(id) ?? new T.Box3();
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      box.union(part.copy(mesh.geometry.boundingBox!).applyMatrix4(placement.fromArray(matrix)));
      boxes.set(id, box);
    }
    const lift = Math.max(size.y, Math.max(size.x, size.z) * 0.5);
    for (const { id, layer } of meshes) {
      const box = boxes.get(id);
      if (!box || displacement.has(id)) continue;
      const offset = box.getCenter(new T.Vector3()).sub(center);
      offset.x *= 1.05;
      offset.z *= 1.05;
      offset.y *= 0.7;
      if (layer === "roof") offset.y += lift * 0.57;
      else if (layer === "proxy") offset.y -= lift * 0.45;
      else if (model.objects.get(id)?.ifcClass.startsWith("IfcSlab")) offset.y -= lift * 0.15;
      displacement.set(id, offset);
    }
  }

  function update(
    view: Appearance,
    fromBelow = false,
    amount = 0,
    floors = Number(view.separated),
  ) {
    const spreading = amount !== spread;
    if (spreading && !displacement.size) prepareExplosion();
    spread = amount;
    const moved = separation !== floors;
    separation = floors;
    cutaway = view.cutaway;
    // The inspector also accepts records without meshes. Never fade the entire scene for one.
    const { selected: selection } = view;
    if (selection !== lastSelection) {
      lastSelection = selection;
      hasGeometry = selection !== null && meshes.some(({ id }) => id === selection);
    }
    const emphasize =
      selection !== null &&
      hasGeometry &&
      !view.hidden.has(selection) &&
      (!view.isolated || view.isolated.has(selection));
    spaces.length = physical.length = 0;
    if (moved) bounds.makeEmpty();
    individual.clear();
    for (const batch of batches.values()) batch.count = 0;
    for (const { id, mesh, edges, layer, remote, matrix, batch, frame } of meshes) {
      if (moved || spreading) {
        // World Y is vertical after web-ifc's axis conversion. Never accumulate offsets.
        mesh.matrix.fromArray(matrix);
        const storey = model.storeys.get(id);
        if (separation && storey !== undefined)
          mesh.matrix.elements[13] += (offsets.get(storey) ?? 0) * separation;
        if (moved && frame) {
          mesh.updateMatrixWorld(true);
          bounds.expandByObject(mesh);
        }
        const shift = spread ? displacement.get(id) : undefined;
        if (shift) {
          mesh.matrix.elements[12] += shift.x * spread;
          mesh.matrix.elements[13] += shift.y * spread;
          mesh.matrix.elements[14] += shift.z * spread;
        }
        mesh.updateMatrixWorld(true);
      }
      const space = layer === "space";
      const active = id === view.selected;
      const highlighted = view.highlighted.has(id);
      const matched = highlighted && !emphasize;
      const suppressed = remote || (cutaway && !spread ? layer === "roof" && hasInterior : space);
      mesh.visible =
        !view.hidden.has(id) &&
        (view.isolated ? view.isolated.has(id) : !suppressed || active || highlighted);
      if (!mesh.visible) continue;
      if (active) {
        // All parts of an occurrence share the same display translation.
        const elements = mesh.matrix.elements;
        selectionOffset.set(
          elements[12] - matrix[12]!,
          elements[13] - matrix[13]!,
          elements[14] - matrix[14]!,
        );
      }
      const item = model.objects.get(id);
      if (item) (space ? spaces : physical).push(mesh);
      let base = space ? room : solid;
      if (cutaway && hasRooms && !spread) {
        const underside = fromBelow && (layer === "proxy" || item?.ifcClass.startsWith("IfcSlab"));
        if (underside || item?.ifcClass.startsWith("IfcWall")) base = wall;
      }
      if (active) mesh.material = space ? selectedRoom : selected;
      else if (matched) mesh.material = space ? matchedRoom : match;
      else if (view.dimmed || (emphasize && !view.colored)) mesh.material = dim;
      else if (view.colored && item) {
        if (emphasize) base = dim;
        const key = `${base.id}:${item.ifcClass}`;
        let material = colors.get(key);
        if (!material) {
          material = base.clone();
          material.color.set(classColor(item.ifcClass));
          colors.set(key, material);
        }
        mesh.material = material;
      } else mesh.material = base;
      mesh.renderOrder = active ? 2 : matched ? 1 : 0;
      if (batch) {
        if (active || matched || (batch.count > 0 && batch.material !== mesh.material)) {
          individual.add(mesh);
        } else {
          batch.material = mesh.material;
          batch.setMatrixAt(batch.count++, mesh.matrix);
        }
      }
      if (edges) {
        edges.visible = active || (!emphasize && mesh.material !== dim);
        edges.material = active ? outline : space ? contour : ink;
        edges.renderOrder = active ? 3 : 0;
      }
    }
    for (const batch of batches.values()) {
      batch.visible = batch.count > 0;
      if (!batch.visible) continue;
      batch.instanceMatrix.needsUpdate = true;
      batch.computeBoundingSphere();
    }
  }

  return {
    scene,
    bounds,
    selectionOffset,
    update,
    boundsFor(id: number) {
      const target = new T.Box3();
      for (const part of meshes) {
        if (part.id === id && part.mesh.visible) target.expandByObject(part.mesh);
      }
      return target.isEmpty() ? null : target;
    },
    pick(ray: T.Raycaster) {
      const hit =
        ray.intersectObjects(cutaway && !spread ? spaces : physical, false)[0] ??
        ray.intersectObjects(cutaway && !spread ? physical : spaces, false)[0];
      return hit ? ids.get(hit.object)! : null;
    },
    dispose() {
      for (const batch of batches.values()) batch.dispose();
      for (const { surface, edges } of shapes.values()) {
        surface.dispose();
        edges?.dispose();
      }
      for (const material of [
        solid,
        room,
        wall,
        dim,
        selected,
        match,
        selectedRoom,
        matchedRoom,
        ink,
        contour,
        outline,
      ]) {
        material.dispose();
      }
      for (const material of colors.values()) material.dispose();
    },
  };
}
