import { IFC4, type Handle, type IfcLineObject } from "web-ifc";

// web-ifc declares STEP enums as classes with static members, but reads { type, value }.
function token(item: object | null): string {
  return item && "value" in item && typeof item.value === "string" ? item.value : "";
}

const prefixes: Record<string, [mark: string, exponent: number]> = {
  EXA: ["E", 18],
  PETA: ["P", 15],
  TERA: ["T", 12],
  GIGA: ["G", 9],
  MEGA: ["M", 6],
  KILO: ["k", 3],
  HECTO: ["h", 2],
  DECA: ["da", 1],
  "": ["", 0],
  DECI: ["d", -1],
  CENTI: ["c", -2],
  MILLI: ["m", -3],
  MICRO: ["µ", -6],
  NANO: ["n", -9],
  PICO: ["p", -12],
  FEMTO: ["f", -15],
  ATTO: ["a", -18],
};

const symbols: Record<string, string> = {
  METRE: "m",
  SQUARE_METRE: "m²",
  CUBIC_METRE: "m³",
  GRAM: "g",
  SECOND: "s",
  WATT: "W",
  PASCAL: "Pa",
  RADIAN: "rad",
  DEGREE_CELSIUS: "°C",
};

function symbol(unit: IfcLineObject): string | undefined {
  if (unit instanceof IFC4.IfcSIUnit) {
    const prefix = token(unit.Prefix);
    const name = token(unit.Name);
    if (!Object.hasOwn(symbols, name)) return prefix + name;
    return (prefixes[prefix]?.[0] ?? prefix) + symbols[name];
  }
  if (unit instanceof IFC4.IfcConversionBasedUnit || unit instanceof IFC4.IfcContextDependentUnit)
    return unit.Name.value;
  if (unit instanceof IFC4.IfcMonetaryUnit) return unit.Currency.value;
  if (unit instanceof IFC4.IfcDerivedUnit)
    return unit.UserDefinedType?.value ?? token(unit.UnitType);
  return undefined;
}

type Lookup = (ref: Handle<unknown> | IfcLineObject) => IfcLineObject;

function inMetres(value: number, unit: IfcLineObject, lookup: Lookup, dimension: 1 | 2) {
  const kind = dimension === 1 ? "LENGTHUNIT" : "AREAUNIT";
  const name = dimension === 1 ? "METRE" : "SQUARE_METRE";
  let seen: Set<number> | undefined;
  while (unit instanceof IFC4.IfcConversionBasedUnit) {
    seen ??= new Set();
    if (unit instanceof IFC4.IfcConversionBasedUnitWithOffset || seen.has(unit.expressID))
      return null;
    seen.add(unit.expressID);
    const factor = lookup(unit.ConversionFactor);
    if (!(factor instanceof IFC4.IfcMeasureWithUnit)) {
      if (dimension === 1) return null;
      throw new Error("Missing conversion factor");
    }
    const scale: unknown = factor.ValueComponent.value;
    if (typeof scale !== "number" || !Number.isFinite(scale) || scale <= 0) return null;
    value *= scale;
    unit = lookup(factor.UnitComponent);
    if (!(unit instanceof IFC4.IfcNamedUnit) || token(unit.UnitType) !== kind) return null;
  }
  if (!(unit instanceof IFC4.IfcSIUnit) || token(unit.Name) !== name) return null;
  const prefix = prefixes[token(unit.Prefix)];
  if (!prefix) return null;
  // A prefix scales each dimension. Divide by the exact integer for sub-metre units.
  const exponent = dimension * prefix[1];
  const result = exponent < 0 ? value / 10 ** -exponent : value * 10 ** exponent;
  return Number.isFinite(result) ? result : null;
}

export function readUnits(project: IFC4.IfcProject, lookup: Lookup) {
  const defaults = new Map<string, IfcLineObject>();
  let ambiguousLength = false;
  if (project.UnitsInContext) {
    const assignment = lookup(project.UnitsInContext);
    if (!(assignment instanceof IFC4.IfcUnitAssignment)) throw new Error("Missing project units");
    for (const ref of assignment.Units) {
      const unit = lookup(ref);
      if (unit instanceof IFC4.IfcNamedUnit || unit instanceof IFC4.IfcDerivedUnit) {
        const kind = token(unit.UnitType);
        if (kind === "AREAUNIT" && defaults.has(kind))
          throw new Error("Ambiguous project area unit");
        if (kind === "LENGTHUNIT" && defaults.has(kind)) ambiguousLength = true;
        defaults.set(kind, unit);
      }
    }
  }

  function label(measure: IFC4.IfcValue, explicit: IFC4.IfcUnit | null) {
    if (explicit) return symbol(lookup(explicit));
    if (!("name" in measure) || !measure.name.endsWith("MEASURE")) return;
    const kind = measure.name
      .replace(/^IFC(?:POSITIVE|NONNEGATIVE)?/, "")
      .replace(/MEASURE$/, "UNIT");
    const unit = defaults.get(kind);
    return unit && symbol(unit);
  }

  function area(quantity: IFC4.IfcQuantityArea) {
    const value: unknown = quantity.AreaValue.value;
    if (typeof value !== "number" || !Number.isFinite(value))
      throw new Error("Invalid net floor area");
    const record = quantity.Unit ? lookup(quantity.Unit) : defaults.get("AREAUNIT");
    if (!record) return { value, unit: null, squareMetres: null };
    if (!(record instanceof IFC4.IfcNamedUnit) || token(record.UnitType) !== "AREAUNIT")
      throw new Error("Expected an area unit");
    const source: "explicit" | "project" = quantity.Unit ? "explicit" : "project";
    const unit = { id: record.expressID, source, label: symbol(record) };
    return { value, unit, squareMetres: inMetres(value, record, lookup, 2) };
  }

  function lengthScale() {
    const length = defaults.get("LENGTHUNIT");
    return length && !ambiguousLength ? inMetres(1, length, lookup, 1) : null;
  }

  return { label, area, lengthScale };
}
