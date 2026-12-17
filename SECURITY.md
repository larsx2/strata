# Security

## Report a vulnerability privately

Report unexpected transfers of building data, exposed credentials or instructions executed from model text as security issues. See the [privacy rules](PRD.md#rules-for-trustworthy-answers).

1. On this repository’s GitHub security tab, choose **Report a vulnerability**. Do not open a public bug report or pull request with the details.
2. If the button is missing, open a blank issue asking only “How can I contact the maintainer privately about security?” Wait for a private channel before sharing details.
3. In private, include the affected revision, environment, steps to reproduce, expected behavior and potential impact. Use synthetic data. Omit client files, identifying screenshots, credentials, private prompts and provider logs.

If a credential leaked, revoke or rotate it immediately. Removing it from a report or commit is not enough.

## Local use

Use the supplied developer or preview server on loopback only. Do not expose it through a tunnel, shared network or public reverse proxy. The consent header and origin checks are not authentication against software already running on your computer. Keep private files outside the project and server roots.

The browser reads IFC data in a worker and renders model text as text. Strata has no model-write operation. A worker is not a complete sandbox against excessive CPU, memory use, malformed geometry or parser vulnerabilities. Only open files from trusted sources. Replacing the model discards its session, including pending actions.

## Optional remote interpretation

Manual exploration and **Find** stay local. Review the model summary in the ChatGPT menu before sending anything in **Ask**. Only share data and images you have permission to send.

- **Standard chat:** Pressing Enter or Send in the composer sends OpenAI one request via the local Codex CLI. It includes your message, up to six prior text exchanges, a bounded model summary and the current image if you attached one. The summary can include object names and IDs, selected properties, direct materials, parent records, bounding dimensions, room uses, areas, storeys, contents and result samples.
- **Investigate:** Opting in for one question permits up to three additional requests. Each repeats your question with [limited evidence](specs/007-provider.md) such as storey names, IDs and measured values. Follow-ups omit chat history and attachments.

Strata keeps threads in browser memory until you change files or reload. Attached images are re-encoded as JPEGs. Only the current attachment goes with a message, not earlier images or the IFC file. The local server uses a private temporary directory for each request and removes it on completion.

Use a trusted, current CLI with subscription sign-in and extra usage disabled. The CLI owns credentials and may apply managed policies and account metadata. Strata uses a temporary working directory with tools disabled and accepts only validated read and view actions. Cancel prevents a pending response from changing the workspace; it cannot retract content already sent or reverse usage. A static build without the local endpoint supports manual and offline operation only.

Keep Promptfoo results and browser traces private. [Live evaluations](docs/evaluations.md) require separate consent. Never run them on client data or untrusted pull requests.
