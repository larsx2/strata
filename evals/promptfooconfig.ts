import { cases } from "./cases";

export default {
  description: "Strata · independent IFC answer keys",
  sharing: false,
  evaluateOptions: { cache: false, maxConcurrency: 1 },
  prompts: ["{{question}}"],
  providers: ["file://provider.ts"],
  defaultTest: { assert: [{ type: "javascript", value: "file://score.ts" }] },
  tests: Object.entries(cases)
    .filter(
      ([, { fixture }]) =>
        process.env.STRATA_IFC_BENCH === "1" || ["house", "controlled", "nordic"].includes(fixture),
    )
    .map(([id, { question, fixture }]) => ({
      description: `${fixture}: ${id}`,
      vars: { id, question },
    })),
};
