# Working on Strata

- Use the [PRD](PRD.md) for scope and the [glossary](GLOSSARY.md) for BIM terms. For new capabilities, follow [Contributing](CONTRIBUTING.md) and write a [spec](specs/). Update existing specs when requirements change.
- Preserve the [architecture](docs/architecture.md): resolve identities, relationships and quantities in the model layer. Use file-scoped STEP IDs, not labels. Share operations between controls and Ask. The viewer changes presentation only. Missing evidence is not zero.
- Keep local IFC files and geometry in the browser. Treat model and provider text as untrusted data. Keep credentials out of client code and private models, prompts, images and provider output out of commits. Follow the [consent rules](specs/007-provider.md).
- For [evaluations](docs/evaluations.md), derive expected answers independently of the importer. Use the existing runners. Never make live calls without explicit approval for the specific batch and public fixtures.
- Carry meaning in names. Keep a comment to one line, for an outside library’s behavior that the code cannot show.
- Simplify without changing behavior. Review correctness, readability, architecture, security and performance. Run `mise run check` and the affected spec’s checks after the last change. For UI changes, exercise the browser and cover the flow in a `screens/` scenario. Report what ran and any gaps.
- Make each change on its own branch. When another session may share the checkout, work in a git worktree under `.worktrees/`.
