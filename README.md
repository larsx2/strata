# Strata

Strata is an open-source, read-only **IFC4 viewer**. Explore a building in 3D, compare rooms across floors and follow a result back to the record in the original file. You can ask questions through ChatGPT, or do the same investigation with filters and the model tree. No account is needed to use the viewer.

[Get started](#get-started) · [90-second walkthrough](#a-90-second-walkthrough) · [Ask](#ask-about-a-model) · [Architecture](docs/architecture.md) · [Limitations](docs/limitations.md) · [Contributing](CONTRIBUTING.md)

![Strata showing the sample house separated into its roof, walls, kitchen and floor, alongside its IFC hierarchy](docs/assets/house.png)

## Get started

From the project root, review [mise.toml](mise.toml) and use [mise](https://mise.jdx.dev/) to install the pinned Bun version:

```sh
mise trust
mise install
mise run setup
mise exec -- bun run dev
```

Open the printed localhost URL in a desktop browser with WebGL 2. Strata opens the sample house in **Exterior**. Choose **Interior** to see and pick rooms. **Open IFC** replaces the sample with a local file. The viewer reads one IFC4 STEP file at a time in a browser worker. IFC2x3, IFC4.3, RVT and editing are outside this prototype’s scope.

## Try the viewer

Choose **2D** (or press **P**) for a floor plan. Select a storey and adjust the cut height in metres. Only geometry crossing the plane appears. Room areas come from IFC records, not the outlines. Switch back to **3D** to see the selected object in context.

**Why are there only two rooms if the house has a kitchen?** Choose **All objects** in Find and search for `kitchen`. Select the result. The inspector identifies `#116` as furniture inside the living room, not a third space. In the [source file](fixtures/models/Building-Architecture.ifc), `#86` groups the living room and entry hall under the ground floor. `#119` puts the kitchen inside the living room. Those IDs belong to this file only.

Press **E** to take the house apart and again to reassemble it. Drag to orbit, right-drag to pan and scroll to zoom. Right-click an element to hide or isolate it. **R** restores the view, **?** lists shortcuts and **⌘K / Ctrl+K** searches actions.

## A 90-second walkthrough

**Which floor has the most recorded net area in meeting rooms larger than 20 m²?** Download the [Nordic office](specs/004-office.md) first with `sh fixtures/office/fetch.sh nordic` (requires `curl`, `shasum` and Python 3). Open the resulting `.ifc` in `fixtures/office/` and wait for the model to load.

1. **0–30 s · Filter.** Switch to **Interior**. In **Find → Rooms → Filters**, set **Recorded use** to `Meeting`, **Net area above** to `20` and check **Group by storey**. Apply the filters.
2. **30–60 s · Compare.** Nine spaces qualify. **Level_04** leads with four rooms totaling **94.280387 m²**. Expand **6 with unknown use** to see which spaces on that floor could not be classified.
3. **60–90 s · Verify.** Press **S** to separate floors. Select `#54432` on Level_04, inspect its recorded quantity and compare it with the [independent answer key](fixtures/office/expected.json). Reset the view. The filtered IDs and totals stay the same.

![Nordic office with meeting rooms highlighted and the four Level_04 results listed beside the floor comparison](docs/assets/office.png)

The answer is about **known quantities**. Of 304 spaces, 63 have unresolved use. Strata does not infer that they are meeting rooms or count missing area as zero. [See the reconciliation](fixtures/office/reconciliation.md).

## Ask about a model

Install the [Codex CLI](https://developers.openai.com/codex/cli/), run `codex login` and sign in with ChatGPT. The local server needs `codex` on its PATH and the default file-based sign-in. Check with `codex login status`. No API key is required. A static build alone cannot run Ask.

- **Ask** can explain a selection or propose a viewer action. Try “What am I looking at?” Its text is written before any proposed action runs. Check the result in Find.
- **Investigate** can look up evidence before answering. Enable it for one question and try the office comparison above. Strata computes the figures locally and links the answer to its source objects. A valid calculation can still use the wrong filter.

**Before sending:** review the summary in the composer. Send shares your question, a bounded model summary, up to six previous exchanges and any attached image with OpenAI. Investigate permits up to three further requests with lookup results. The IFC file and mesh buffers stay in the browser. Text and images can reveal sensitive information. Subscription usage applies. [Privacy and security](SECURITY.md) · [Provider requirements](specs/007-provider.md)

## Try the offices

For a small boundary case, open the [controlled office](fixtures/controlled/office.ifc) and repeat the filter. Only `#103` qualifies. `#102` is exactly 20 m² and `#104` lacks area evidence. Compare the [design key](fixtures/controlled/KEY.md) with the [Nordic walkthrough](#a-90-second-walkthrough).

## Try larger IFC4 models

Run `mise run fetch-models` with `curl` and `shasum`, then reload and click the filename to switch models. This downloads 11 optional [IFC-Bench exports](fixtures/ifc-bench/files.tsv) (~325 MB) into `fixtures/ifc-bench/models/` and verifies SHA-256. Start with West Riverside Hospital’s architecture or mechanical model. Switching files clears the conversation. The downloads are neither committed nor bundled.

## Evaluating the viewer

`mise run check` runs Oxfmt, Oxlint, type checks, the sample digest check and Vitest. `mise exec -- bun run test:browser` exercises the production viewer with Chrome and Node.js 24.15+ on 24.x or Node 26+. Neither requires ChatGPT.

[Evaluation results and commands](docs/evaluations.md) distinguish browser checks, independent IFC comparisons and opt-in live runs. The live set used fixed prompts, not held-out questions. Opening a file does not prove that every shape rendered correctly.

[Product scope](PRD.md) · [Glossary](GLOSSARY.md) · [Specs](specs/) · [Report a vulnerability](SECURITY.md)

## License

Strata’s original code is [MIT](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for the site and [fixture credits](fixtures/THIRD_PARTY_NOTICES.md) for evaluation models. The house rendering uses buildingSMART International’s Simple Scene under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The Nordic screenshot and answer key adapt [BIM4LCA](specs/004-office.md#get-the-public-exports), © 2024 Nordic Innovation, and are shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Both screenshots show Strata’s rendering of unchanged models.
