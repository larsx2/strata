# <img src="public/favicon.svg" width="32" alt=""> Strata

**Explore IFC4 buildings in 3D and 2D, right in your browser.** Find rooms and building elements, compare floors and inspect the records behind each result. Strata is open source and read-only. No account required. ChatGPT is optional.

![West Riverside Hospital in Strata, with its curved wings colored by IFC class and eight storeys in the model tree](docs/assets/hospital.png)

_West Riverside Hospital · 15,316 objects · 8 storeys · 19 IFC classes_

## Get started

Install [mise](https://mise.jdx.dev/), then run:

```sh
git clone https://github.com/larsx2/strata.git
cd strata
# Review mise.toml before trusting the project.
mise trust
mise install
mise run setup
mise exec -- bun run dev
```

Open the printed localhost URL in a desktop browser with WebGL 2. The sample house opens automatically. Choose **Open IFC** to load your own file. Strata reads one IFC4 STEP file at a time. IFC2x3, IFC4.3 and RVT aren’t supported.

## Separate floors

Press **S** to spread the storeys apart, then zoom in to compare the wings floor by floor. Press **S** again to bring them back together. **C** colors objects by IFC class.

![Close-up of West Riverside Hospital with storeys separated vertically, exposing the internal layouts of the curved wings](docs/assets/storeys.png)

To open this model, run `mise run fetch-models`, reload and click the filename. Choose **West Riverside Hospital → Architecture**.

## A 90-second walkthrough

Download the public Nordic office with `sh fixtures/office/fetch.sh nordic` (requires `curl`, `shasum` and Python 3). Open the downloaded IFC file in `fixtures/office/`. You can follow along with ChatGPT or use **Find** to reproduce the comparison offline.

### Ask a question and check the answer

In **Ask**, enable **Investigate** and ask: “Which floor has the most meeting-room area among rooms larger than 20 m²?”

![Ask Strata showing the live ChatGPT investigation beside the Nordic office, with the four qualifying rooms on Level_04 listed under Evidence](docs/assets/ask.png)

ChatGPT chose the lookup. Strata calculated the subtotal from the IFC file. Open **Evidence** to see the four rooms behind the answer. The **63 unassessed** spaces have no confirmed use, so the result is a known subtotal, not a claim about every room.

### Follow a room from the building to the plan

Select **547 · MEETING** in the answer and press **P**. The room appears in cyan on Level_04. The conversation stays open alongside the inspector, where you can trace **27.10 m²** back to the recorded quantity for `#54432`.

![Room 547 selected from Ask’s evidence, highlighted in the Level_04 floor plan and linked to its IFC net area in the inspector](docs/assets/plan.png)

The plan cuts through the building at **1.2 m** by default. Change the storey or cut height to see what intersects the plane. Room areas come from the IFC records, not the outlines.

<details>
<summary>Reproduce the comparison in Find without ChatGPT</summary>

1. Choose **Interior → Find → Rooms → Filters**. Set **Recorded use** to `Meeting`, **Net area above** to `20` and check **Group by storey**. Apply the filters.
2. Expand **Level_04**. The four qualifying rooms total **94.280387 m²**. Select `#54432` and press **P** to see it in plan.
3. Check **6 with unknown use**. Across the entire file, 63 of 304 spaces have unresolved use. The ranking covers known quantities only. Strata doesn’t guess how those spaces are used or count missing area as zero.

![Strata showing nine meeting rooms highlighted inside the Nordic office in 3D, with floor-by-floor area totals in Find](docs/assets/office.png)

For a smaller test, open `fixtures/controlled/office.ifc` and repeat the filter. Only `#103` qualifies. `#102` is exactly 20 m² and `#104` has no recorded area.

</details>

### Take the sample house apart

Press **E** to move individual components apart. The assembled house is on the left. On the right, the roof lifts away and the walls spread out, revealing the orange kitchen unit.

![Before and after pressing E: the same house from the same angle, assembled on the left and exploded on the right](docs/assets/house.png)

Why does the house have a kitchen but only two rooms? Search for `kitchen` in **Find** and select `#116`. The export classifies it as furniture inside the living room, not a third room.

Press **E** again to reassemble the house. Right-click an element to isolate or hide it. **R** resets the view, **?** lists shortcuts and **⌘K / Ctrl+K** opens the command palette.

## Ask about a model

Select an element and ask **“What am I looking at?”** Ask can explain the selection or propose a viewer action. It writes its reply before the action runs, so check the result in Find.

**Investigate** runs lookups before answering. Check the filters above the evidence: a correct calculation can still answer the wrong question.

<details>
<summary>Connect ChatGPT and review what gets shared</summary>

Install the [Codex CLI](https://developers.openai.com/codex/cli/), run `codex login` and sign in with ChatGPT. Verify with `codex login status`. The local server needs `codex` on its PATH and the default file-based sign-in. No API key is required. A static build alone cannot run Ask.

Review the summary in the composer before sending. OpenAI receives your question, a bounded model summary, up to six previous exchanges and any attached image. Investigate allows up to three additional requests with lookup results. The IFC file and mesh buffers stay in the browser, but text and screenshots can disclose sensitive information. Subscription usage applies.

</details>

## More models and checks

Run `mise run fetch-models` with `curl` and `shasum` to download 11 optional IFC-Bench exports (~325 MB) and verify their SHA-256 hashes. Reload and click the filename to switch models. Try West Riverside Hospital’s architecture or mechanical model. Switching files clears the conversation.

`mise run check` runs formatting, lint, types, sample verification and unit tests. `mise exec -- bun run test:browser` exercises the production viewer with Chrome and Node.js 24.15+ on 24.x or Node 26+. Neither requires ChatGPT.

[Architecture](docs/architecture.md) · [Evaluation results](docs/evaluations.md) · [Limitations](docs/limitations.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

## License and credits

Strata’s original code is licensed under the [MIT License](LICENSE). See the [third-party notices](THIRD_PARTY_NOTICES.md) and [model credits](fixtures/THIRD_PARTY_NOTICES.md).

Strata renders the original models without changing the IFC files.

- Hospital screenshots and social preview: W. Solihin, _West Riverside Hospital IFC Models_, OpenIFC Model Repository, University of Auckland ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)).
- Office screenshots and answer key: adapted from BIM4LCA, © 2024 Nordic Innovation ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)).
- House comparison: buildingSMART International, Simple Scene ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).
