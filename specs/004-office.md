# 004 · Verify the office

[Requirements M5–M7](../PRD.md#required-behavior) · [Independent STEP review](../fixtures/office/reconciliation.md)

## Question

“Show meeting rooms larger than 20 m² across all storeys.” An architect should be able to verify every match against a real, redistributable IFC4 export. Keep the house walkthrough and controlled boundary cases separate. See the [glossary](../GLOSSARY.md) for recorded room use, spatial aggregation, room area and partial totals.

## Contract

- Pin one public architectural export by revision and SHA-256. Preserve attribution and redistribution terms. Fetch explicitly, never on opening Strata or running ordinary tests. Reject different bytes.
- Require multiple storey elevations, space geometry and recorded use. Names alone support only a confirmed name search, not the functional question. Do not edit the export to supply missing evidence.
- Follow spatial aggregation to storeys. Compare like room quantities in m² before rounding. Record source IDs, units, strict threshold exclusions, unknowns and totals by storey. Never substitute geometry or slab quantities.

## Verification

Establish the key independently of Strata and reconcile it against STEP records with a second reviewer. Compare both input paths with the exact unordered space IDs, per-room evidence, omissions and subtotals. Separately verify picking, separation, focus and reset in the browser. A matching count or a drawable shape alone does not pass.

## Get the public exports

From the repository root with `curl`, `shasum` and Python 3, run `sh fixtures/office/fetch.sh nordic` for BIM4LCA or `sh fixtures/office/fetch.sh digitalhub` for the name-search counterexample. The [script](../fixtures/office/fetch.sh) saves unchanged IFC files in `fixtures/office/` outside version control. Repeat to verify cached files offline. A changed archive, unsupported range request or digest mismatch is a failure; do not replace a key to accommodate it.

Both exports contain original author metadata. See [fixture credits and redistribution terms](../fixtures/THIRD_PARTY_NOTICES.md).

## Independent key

For the Nordic permit design, cross-check RAVA3Pro `21-04`, the type’s `Kokoustila | KOKOUS` and occurrence occupancy `0400-21-04`. This mapping is specific to the export. Compare `Qto_SpaceBaseQuantities.NetFloorArea` strictly above 20 m². The [STEP review](../fixtures/office/reconciliation.md) documents the evidence behind the [answer key](../fixtures/office/expected.json).

## Why DigitalHub is not the functional key

DigitalHub records labels but no functional classification. Only after confirmation, search `IfcSpace.LongName` for `Konferenzraum` and apply the same area threshold. Compare with the [name-search key](../fixtures/office/digitalhub.json). Recorded meeting use remains unknown.
