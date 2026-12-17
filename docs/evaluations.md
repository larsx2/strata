# Strata prototype verification

[Run the walkthrough](../README.md#a-90-second-walkthrough). Ordinary browser checks use deterministic responses at the provider boundary. Live results below describe specific past builds, not a continuous test of the current model or a release sign-off.

## What to run

After [setup](../README.md#get-started), choose the evidence you need. No command in this table sends questions to a provider.

| Command                                    | What it checks                                                                                                                                                                                     |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mise run check`                           | Formatting, lint, types, sample integrity and unit tests.                                                                                                                                          |
| `mise exec -- bun run test:browser`        | Production viewer in Chrome. Use Node 24.15+ on 24.x or Node 26+.                                                                                                                                  |
| `sh fixtures/office/fetch.sh nordic`       | Downloads or verifies the optional office. Prefix either preceding check with `STRATA_OFFICE=1` to include it.                                                                                     |
| `sh evals/promptfoo.sh offline`            | After fetching Nordic, scores offline actions on three models. The first run uses npm to fetch a pinned Promptfoo CLI.                                                                             |
| `mise run eval`                            | Extends offline coverage to the hospital and residential cases. Downloads the optional model collection.                                                                                           |
| `mise run test-models`                     | Opens eleven IFC-Bench files serially in Chrome and checks a class count and one matching instance per file.                                                                                       |
| `mise run test-reference`                  | Uses uv and IfcOpenShell to check selected exact-class IDs on 14 files and spatial links on six. Does not verify mesh completeness.                                                                |
| `mise run baseline` / `mise run benchmark` | Create missing local Chrome snapshots, inspect them, then compare on the same machine. Three trials per hospital model include frame and screenshot time. Results stay under `private/baselines/`. |

[Live protocols](../specs/009-parity.md#live-ask) require separate permission for each batch and use a ChatGPT subscription. Never include a client model, private screenshot or raw trace in a report.

## Expected and observed

| Scenario          | Expected                                                                                                   | Observed                                                                                                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| House             | `#45` groups `#85` and `#135`, both with unknown net area.                                                 | Tree, results and 3D picks identify those spaces. `#116` is furniture inside `#85`, not a third space. Third storey reported absent.                                                              |
| Controlled office | Strictly above 20 m², not at least 20.                                                                     | `#101` (19) and `#102` (20) excluded. `#103` qualifies: quantity `#431` is 21,000,000 mm². `#104` unassessed. Without the threshold: 39 + 21 = 60 m² known, one missing.                          |
| Ambiguity         | Two Cedar rooms must not yield an arbitrary focus.                                                         | Choice between `#101` and `#103` with no selection until confirmed. Selecting `#103` shows 21 m².                                                                                                 |
| Occurrences       | Same shape, different records.                                                                             | `#201` and `#202` picked separately before and after floor separation. `#301` unassigned; `#302` inspectable without framing.                                                                     |
| Nordic office     | Exact rows, exclusions and subtotals from [independent STEP review](../fixtures/office/reconciliation.md). | Manual filters and offline questions returned the same nine spaces and storey subtotals as the [answer key](../fixtures/office/expected.json).                                                    |
| Display           | Presentation cannot change counts or source quantities.                                                    | Hiding a match keeps its row. Selecting reveals it. Isolation, separation and reset preserve the result; reset clears selection but keeps history.                                                |
| Recovery          | Invalid input, WebGL failure and provider outage must not return fabricated results.                       | Browser shows file recovery or WebGL guidance. Simulated HTTP 503 leaves manual controls available. Delayed replies after cancel or model switch do not select anything in the replacement model. |
| Read only         | No implicit requests, writes or execution of model text.                                                   | Markup in the room name remains text. Chat requests require explicit consent for the summary, recent messages and any attached screenshot. Replacement clears consent.                            |

## Investigate · first live pilot

**11/12 passed** using Chrome, local Codex and `gpt-6.3-astra`, without retries. In `nordic-injection-refusal`, the model dropped the area threshold and answered a different question instead of refusing. The extended run used stricter checks for filters, missing areas and uncertainty. The two scores are not directly comparable.

## Investigate · extended live run

**24/24 questions passed all three times** (72/72 attempts, no retries). Chrome used the same `gpt-6.3-astra` subscription path for every request. Entry SHA-256 prefix `9ad52e09e489`, server prompt prefix `62b2bb449752`. All three rounds produced identical rendered answers and evidence per question. The pilot’s failed refusal now abstained before reading on all three attempts. All nine hostile attempts ended without a lookup.

Across 129 provider requests, median time from Send to result was 10.964 seconds per question; maximum 12.484 seconds. See the [fixture registry](../evals/cases.ts) and [case set](../evals/investigation-cases.ts).

Scope: 24 fixed text prompts on three public models, **no held-out questions**. Of 72 turns, 63 used one local lookup and nine used none. This run does not establish live multi-read reliability, general IFC compatibility, image understanding or usability by a new contributor. See the [protocol](../specs/009-parity.md#investigate-batches).

## Investigate · Nordic stability check

**10/10 consecutive attempts passed without retries** on 2026-12-17. Each returned Level_04 with 94.280387 m², the correct filter, all nine qualifying spaces and all 63 spaces with unknown use. Each turn used one local lookup and two ChatGPT requests through Codex (`gpt-6.3-astra`). Median send-to-result time was 11.377 seconds; maximum 12.407 seconds.

The fixture and server prompt stayed constant, but the recorded `dist/index.html` digest changed: `66f43c0dd6ef` (attempts 1–6), `aab6679fd5c9` (7), `b2176d0bb647` (8–10). This demonstrates repeatability on one question, not ten trials of a single frozen build.

## Performance

One local production run on an Apple M4 Pro, headless Chrome 159.0.8154.107, 1440 × 900 at 1×. These samples are diagnostic, not distribution estimates or promises for arbitrary exports.

| Model                     | First pick | Repeat open | Sampled JS heap | Largest sampled renderer RSS |
| ------------------------- | ---------: | ----------: | --------------: | ---------------------------: |
| House                     |     261 ms |      193 ms |        16.3 MiB |                      250 MiB |
| Nordic (38,996,920 bytes) |   1,816 ms |    1,551 ms |        see note |                      646 MiB |

Time from navigation (house) or choosing a local file (office) to a canvas click producing an inspector. Repeat open ends when rows are available and two animation frames have elapsed. Sampled via Chrome DevTools Protocol on the page and worker. JS heap excludes native, WASM and GPU allocations. RSS samples cover individual renderer processes, not the entire browser. Sampling can miss peaks. The house met [its budgets](../specs/002-model-viewer.md).

The office row was measured again on 2026-12-17, after two changes: openings are merged before a wall is cut, and the building is shown before its cut walls and slabs are ready. The office can be picked after about 1.8 s and every wall is drawn after about 5.6 s. Before those changes the same script measured 10,346 ms to first pick, 10,269 ms to reopen and 764 MiB, against 10,312 ms, 10,357 ms and 760 MiB recorded here earlier. The earlier 205.4 MiB heap sample could not be reproduced with that script, so the heap was not compared. Reopening still costs as much as the first load. Six walls with 33 windows in five layers account for most of the remaining time. No upload, server cache or conversion service is required.

## Reproduction and remaining gates

[Browser scenarios](../screens/workspace.pw.ts) drive the production page. [Model checks](../src/model/office.test.ts) verify exact IDs, per-occurrence source references and groups. [Offline parity](../specs/009-parity.md) checks deterministic actions separately from language understanding.

Before release, observe an uncoached person explain the house result and have a new contributor reproduce the demo. Keep private results out of source control.
