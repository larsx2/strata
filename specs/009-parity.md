# 009 · Check assistant parity

[Requirements M6–M8](../PRD.md#required-behavior) · [Evaluation results and limits](../docs/evaluations.md) · [Consent](007-provider.md)

Compare interpreted requests against independent fixture evidence, not prose or the manual path alone. Promptfoo exercises the deterministic grammar and dispatches validated operations locally. Playwright evaluates [interactive ChatGPT conversations](007-provider.md) through the actual browser interface.

- House: STEP `#86` assigns only `#85` and `#135` to `#45`; `#119` contains furniture, not another room. Paraphrases must resolve the same storey. Both areas are unknown. Check follow-up focus, missing targets, an absent storey and refusal of edits and code. A failed provider is not a refusal.
- [Controlled office](../fixtures/controlled/KEY.md): distinguish the two Cedars before focusing. Check exact window and storey targets, separation and reset. The strict filter returns `#103` only; `#104` is unassessed. Unfiltered, 60 m² is a partial total.
- [Real office](004-office.md): use the independent [Nordic answer key](../fixtures/office/expected.json) for the same meeting-room question. Check exact unordered IDs, recorded-use and area criteria, individual areas, totals by storey, exclusions and omissions. A name match cannot stand in for use.

## Extended evidence

`mise run test-reference` compares selected exact-class IDs across the three core models and all eleven local IFC-Bench exports. For the core models, hospital architecture, Digital Hub ventilation and Fantasy Office 2, compare building/storey and storey/space aggregate links, space contents and storey assignments. Resolve disagreements against the original STEP records; this is not a geometry oracle. Keep generated evidence private.

`mise run eval` also covers an empty class, two hospital dock doors and their similarly named openings, a selected mechanical duct and the German-labelled residential stair flight. A wrong identity, missing ambiguity or failed import fails the case.

## Live Ask

These checks send questions and model context to OpenAI through a signed-in Codex CLI. Get explicit permission for each batch. Use only the specified public fixtures, keep the consent variable scoped to that command and keep all raw output private. Ordinary browser tests make no live calls.

With `STRATA_ASK_CONSENT=1 mise run eval-live`, the assistant should identify and inspect #116 from a screenshot of its row, then report `wood_mdf_plate` on a follow-up without resending the image. This permission covers only the bundled house.

`STRATA_ASK_CONSENT=complex mise run eval-live-complex` authorizes up to six messages and one viewport image across four checksum-verified public exports. Use fresh browser contexts and serial requests without retries. Verify the operation and its effect in the browser, not just fluent prose.

- Nordic: find recorded meeting spaces strictly above 20 m². Compare all nine STEP IDs and the displayed subtotal with the independent key.
- West Riverside architecture and mechanical: ask for doors and duct segments respectively. Check the returned count, exact class and resulting Find count. Follow up on mechanical #3261 and verify its GlobalId.
- Fantasy Residential 1: isolate flight #177632 and identify the spiral form from the viewport capture. Then inspect parent stair #177210 from relationship #196253 without resending the image.

## Investigate batches

Use `STRATA_ASK_CONSENT=pilot mise run eval-agent` only with explicit authorization. The pilot sends 12 public-fixture questions including three hostile requests. Obtain separate approval for `extended` (24 × 3 attempts) and `flagship` (10 repeats). Each question can consume up to four subscription requests. Do not enable retries. These batches are text only; attachment boundaries, follow-ups, cancellation and hostile IFC values also have offline browser checks.

Playwright writes private JSON to `evals/.local/`. Each run annotation records case, attempt, fixture SHA-256, build entry digest, server prompt digest, model slug or HTTP status, read count and elapsed time. Compare exact occurrence sets, omissions, selected storeys, values and refusal state. Review visible answers and evidence separately for wrong filters and unsupported claims. Report first attempts and later corrections separately. Never publish raw Playwright output.

## Reproduce

From the project root after setup, run `mise exec -- bun run test evals` for offline checks. Use Node 24.15+ (24.x) or 26+ and `sh evals/promptfoo.sh` to validate the configuration. The first use downloads the pinned CLI separately via npm. Validation does not call a provider or fetch models.

Fetch the real office with `sh fixtures/office/fetch.sh`. Run `sh evals/promptfoo.sh offline` to score the local command grammar, not a language model. The [custom provider](https://www.promptfoo.dev/docs/providers/custom-api/) refuses unlisted requests. The launcher disables [telemetry and updates](https://www.promptfoo.dev/docs/configuration/telemetry/), [sharing](https://www.promptfoo.dev/docs/usage/sharing/) and response caching.

Keep `evals/.local/` private. Review `offline.json` there for each case, including fixture SHA-256, provider, interpreter and application source hashes. Require every case to pass; missing provenance or unavailable fixtures block release. Only Nordic areas and totals allow a difference below 10⁻¹⁰ m² for decimal parsing and summation. IDs, criteria and thresholds remain exact. Verify actual camera movement and selection separately in Playwright.
