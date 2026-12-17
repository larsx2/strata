import * as S from "effect/Schema";
import type { Mutable } from "effect/Types";

// One definition for the read-only operations that controls and Ask share. Types derive from it.
const text = S.optionalKey(S.String.check(S.isMinLength(1), S.isMaxLength(256), S.isPattern(/\S/)));

const CriteriaSchema = S.Struct({
  ifcClass: text,
  storey: text,
  name: text,
  use: text,
  property: text,
  value: text,
  minArea: S.optionalKey(S.Finite.check(S.isGreaterThanOrEqualTo(0))),
  method: text,
  group: S.optionalKey(S.Boolean),
});
export type Criteria = Mutable<typeof CriteriaSchema.Type>;

export const IntentSchema = S.Struct({
  action: S.Literals([
    "list",
    "focus",
    "reset",
    "highlight",
    "isolate",
    "hide",
    "dim",
    "separate",
    "color",
    "inspect",
  ]),
  id: S.optionalKey(S.Int.check(S.isGreaterThan(0))),
  target: S.optionalKey(S.Literals(["selection", "storey"])),
  property: text,
  criteria: S.optionalKey(CriteriaSchema),
});
export type Intent = typeof IntentSchema.Type;

export interface Appearance {
  hidden: ReadonlySet<number>;
  isolated: ReadonlySet<number> | null;
  highlighted: ReadonlySet<number>;
  dimmed: boolean;
  colored: boolean;
  separated: boolean;
  cutaway: boolean;
  selected: number | null;
}
