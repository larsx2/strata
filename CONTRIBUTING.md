# Contributing to Strata

You can reproduce a bug, improve a walkthrough or test a model query without signing in to ChatGPT. Use the bundled house or [controlled office](fixtures/controlled/KEY.md), never a client project.

## Propose a change

- **Bugs:** Choose **Report a bug** under **Issues → New issue**. Give the steps, expected result and actual result. A focused fix can go straight to a pull request.
- **New capabilities:** Choose **Propose a change** first. Show what someone needs to do with a model and how they could tell the result is correct. Agree on the example before building it.
- **Security or privacy:** [Report privately](SECURITY.md). Do not publish details in an issue, pull request or attachment.

## Specify one capability at a time

Use the [product requirements](PRD.md) for scope and the [glossary](GLOSSARY.md) for BIM terms. Before implementing a new capability, write a short `specs/NNN-name.md` like the [IFC reader spec](specs/001-ifc-reader.md). Cover purpose, boundaries, terms, success and failure cases, and independent evidence for the expected result. Plain Markdown is enough.

Resolve conflicts with the requirements before implementation. Update an existing spec when its behavior changes. An ordinary bug fix needs a regression case, not another spec. Keep shared rules in [AGENTS.md](AGENTS.md).

## Check your work

Review [mise.toml](mise.toml) before trusting the checkout. Follow the [README](README.md) to install the tools and locked dependencies. Then run the same checks as CI:

```sh
mise run check
mise exec -- bun run build
```

`check` covers formatting, lint, types, the house file’s checksum and Vitest. To work on the reader alone, run `mise exec -- bun run test src/model/reader.test.ts`. Use `mise run fmt` to format files.

- Exercise UI changes in a browser through the controls a user would use. For documentation, follow the changed steps and check links.
- Keep manual exploration usable without a provider. Test missing facts and ambiguous requests. For queries, derive expected results independently of the importer. See [evaluations](docs/evaluations.md) for browser checks and optional datasets. Live AI runs require separate consent and are not part of CI.
- For a new fixture, document its source, author, license, modifications and expected results. Only allowlist the specific file after checking redistribution rights. Do not replace the walkthrough model.

## Open a pull request

Keep one change per branch and pull request, including maintainer changes. Don’t push directly to `main`. Use a short title such as `docs: clarify how spaces belong to storeys`. Explain the effect, what you checked and any gaps. Disclose AI assistance and review the result yourself.

Check files, attachments and metadata for private names, credentials, prompts and provider output. Only contribute work you have the right to distribute.
