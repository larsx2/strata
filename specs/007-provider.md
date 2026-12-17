# 007 · Ask with consent

**Ordinary Ask** sends one request to ChatGPT through the local Codex CLI. The response contains prose and at most one validated read or display operation. The browser resolves IDs and applies the operation locally. Free text cannot invoke tools or edit the file. Manual inspection and search require no login.

## What a send shares

Identify ChatGPT in the composer. Let the user review the attachment and inspect the model summary from the ChatGPT menu. Only **Send to ChatGPT** or Enter in the composer authorizes sending. Include:

- The question and at most six previous text exchanges from this thread, which can include local action results.
- Up to 8,000 characters of context, including selection, result samples, counts, names, IDs, properties, materials, storeys, areas and bounding dimensions as available.
- At most one explicitly attached image, re-encoded as JPEG. Never capture the viewport automatically or resend an earlier image.

Keep IFC files, geometry buffers, file paths and credentials out of the payload. Treat all content as untrusted. Redaction cannot guarantee that text or images are free of sensitive details. Only send information the user has permission to share. Clear pending operations, attachments and threads on model replacement.

## Investigate

[Investigate](011-investigation.md) requires a separate choice for one send. Allow at most three local reads and four sequential requests within 180 seconds. Only the initial request includes history and an optional image. Each continuation repeats the question with up to 8,000 characters of ordered read summaries.

A list summary includes counts, net areas, missing and unassessed counts, up to 12 leading storey IDs and up to 12 floor rows with IDs and names (48 characters). An inspection includes occurrence ID, IFC class and net area. The server validates these fields and returns the selected CLI model with each step. The complete report stays local.

## Request handling

The loopback endpoint accepts same-origin JSON, explicit consent, validated fields, bounded data and a single in-flight request. Require a ChatGPT sign-in, an isolated read-only CLI invocation and cleanup of temporary screenshots. Show actionable errors without leaking diagnostics. Cancellation stops the pending action; it cannot retract data already sent.

Test manual use, refusal before consent, file switching, cancellation, unknown actions, chat history, image preparation, invalid uploads and grounded follow-ups without calling a live provider. Evaluate live ChatGPT text and image responses separately with permission.
