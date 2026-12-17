import * as S from "effect/Schema";
import { IntentSchema, type Criteria, type Intent } from "../model/contract";

const decode = S.decodeUnknownSync(IntentSchema, { onExcessProperty: "error" });

export function parseIntent(input: unknown): Intent {
  const intent = decode(input);
  const { action, criteria, id, target, property } = intent;
  const targets =
    Number(criteria !== undefined) + Number(id !== undefined) + Number(target !== undefined);
  const invalid = new Error("Unsupported or ambiguous read-only operation.");
  if (criteria?.value && !criteria.property) throw invalid;
  if (property && action !== "inspect") throw invalid;
  switch (action) {
    case "reset":
    case "color":
    case "separate":
      if (targets) throw invalid;
      break;
    case "list":
      if (id || target) throw invalid;
      break;
    case "inspect":
      if ((criteria && !criteria.name) || target === "storey" || targets > 1) throw invalid;
      break;
    default:
      if (targets !== 1 || (criteria && !Object.keys(criteria).some((k) => k !== "group")))
        throw invalid;
  }
  return intent;
}

const commands: Record<string, Intent> = {
  "reset the view": { action: "reset" },
  "reset view": { action: "reset" },
  "separate floors": { action: "separate" },
  "separate storeys": { action: "separate" },
  "color by class": { action: "color" },
  "isolate this storey": { action: "isolate", target: "storey" },
  "isolate this floor": { action: "isolate", target: "storey" },
  "highlight all windows": { action: "highlight", criteria: { ifcClass: "IfcWindow" } },
  "focus on this": { action: "focus", target: "selection" },
  "focus on this room": { action: "focus", target: "selection" },
  "focus on this space": { action: "focus", target: "selection" },
  "hide this": { action: "hide", target: "selection" },
  "inspect selection": { action: "inspect", target: "selection" },
  "what is its area": { action: "inspect", property: "NetFloorArea" },
};

// Deliberately bounded offline grammar. Unknown language requires a person or an opted-in provider.
export function localIntent(prompt: string): Intent | null {
  const phrase = prompt
    .trim()
    .toLowerCase()
    .replace(/[.?!]$/, "")
    .replace(/\s+/g, " ");
  if (Object.hasOwn(commands, phrase)) return commands[phrase]!;
  const lookup =
    /^what is (?:the )?([a-z][\w. ]{0,100}) of (?:this|the selected) (?:space|room|object|element)$/.exec(
      phrase,
    );
  if (lookup) {
    const property = lookup[1]!;
    return {
      action: "inspect",
      property: property.replaceAll(" ", "") === "netfloorarea" ? "NetFloorArea" : property,
    };
  }
  const focus = /^focus on (?:the )?([^;!?]{1,256})$/.exec(phrase)?.[1];
  if (focus)
    return /^#\d+$/.test(focus)
      ? { action: "focus", id: Number(focus.slice(1)) }
      : { action: "focus", criteria: { name: focus } };
  const match =
    /^(?:show(?: me)?|list|count|which|how many|find|what are|total (?:the )?(?:net )?floor area of) (?:the |all )?(meeting )?(spaces|rooms|windows|walls|doors)(?: are)?(?: (?:larger than|over|above|>) (\d+(?:\.\d+)?) (?:m²|m2|square met(?:res|ers)))?(?: (?:on (?:the )?(.+?)|across all (?:floors|storeys)|by (floor|storey)))?$/.exec(
      phrase,
    );
  if (!match) return null;
  const [, use, kind, minimum, storey, group] = match;
  const criteria: Criteria = { ifcClass: "IfcSpace" };
  if (kind === "windows") criteria.ifcClass = "IfcWindow";
  if (kind === "walls") criteria.ifcClass = "IfcWall";
  if (kind === "doors") criteria.ifcClass = "IfcDoor";
  if (use) criteria.use = "Meeting";
  if (minimum) criteria.minArea = Number(minimum);
  if (storey) criteria.storey = storey;
  if (group) criteria.group = true;
  return { action: "list", criteria };
}
