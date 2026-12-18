import type { Drawing } from "../model/drawing";

export function drawableClasses({ model, parts, pending }: Drawing) {
  const drawable = new Set<number>();
  const legend = new Set<string>();
  const roofClasses = new Set(["IfcRoof"]);
  const otherClasses = new Set<string>();
  let hasInterior = false;
  for (const { id, layer } of [...parts, ...pending]) {
    if (layer !== "roof" && layer !== "proxy") hasInterior = true;
    if (drawable.has(id)) continue;
    drawable.add(id);
    const item = model.objects.get(id);
    if (!item) continue;
    legend.add(item.ifcClass);
    if (layer === "roof") roofClasses.add(item.ifcClass);
    else otherClasses.add(item.ifcClass);
  }
  // A class such as IfcSlab can contain both roofs and ordinary floors.
  for (const type of otherClasses) roofClasses.delete(type);
  if (!hasInterior) roofClasses.clear();
  return { drawable, legend: [...legend].toSorted(), roofClasses };
}
