import { areaOf, effectiveFacts, namesOf } from "../model/query";
import type { IfcModel } from "../model/reader";

export const displayNumber = new Intl.NumberFormat("en", { maximumFractionDigits: 6 });
export const metres = new Intl.NumberFormat("en", { maximumFractionDigits: 3 });
export function areaText(n: number | null) {
  return n === null ? "Net area unavailable" : `${displayNumber.format(n)} m²`;
}
export function label(model: IfcModel, id: number) {
  const item = model.objects.get(id)!;
  return namesOf(item).join(" · ") || item.ifcClass;
}
export function metric(model: IfcModel, id: number, property?: string, method?: string) {
  if (property)
    return (
      effectiveFacts(model, id, property)
        .map((p) => [p.value, p.unit].filter(Boolean).join(" "))
        .join(", ") || `${property} unavailable`
    );
  if (model.objects.get(id)?.ifcClass === "IfcSpace") return areaText(areaOf(model, id, method));
  return undefined;
}
