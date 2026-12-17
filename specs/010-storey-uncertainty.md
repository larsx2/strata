# 010 · Account for uncertainty by storey

[Evidence rules](005-evidence.md) · [Glossary](../GLOSSARY.md) · [Investigate](011-investigation.md)

Before comparing floors, an architect must see which candidates could not be assessed, on which storey and why. The [query](../src/model/query.ts) identifies these candidates. The [comparison](../src/model/query.ts) ranks only known subtotals.

- **Same report.** `uncertainty(model, criteria)` returns the report `query` gives for the same criteria, unchanged: matches, unknown IDs, exclusions, groups, totals and issue. Existing consumers keep calling `query`.
- **Every storey in scope.** List each storey in elevation order, then the unassigned bucket (`storeyId: null`). Floors with no matches or no unassessed candidates are listed with zero counts. A storey filter narrows the list to that storey, or only the unassigned bucket for `Unassigned`. Location comes from recorded containment, aggregation or nesting, never from elevation or geometry.
- **One reason per unassessed candidate.** `property`: the requested property is not recorded. `use`: room use is missing or conflicting. `area`: no single comparable net floor area, including missing, conflicting or unconvertible quantities. `method`: different measurement methods make the area comparison indeterminate, but choosing a method would settle this candidate. A recorded zero area is known and compared like any other value.
- **No double counting.** Each candidate is matched, unassessed or excluded exactly once, on one storey. The unassessed IDs across storeys equal the report's unknown IDs. The match counts equal the group counts.
- **Failure.** An absent or ambiguous storey returns the query's issue and no storey list.

Report the first unresolved filter: property, then use, then area comparison. Unassessed candidates are not confirmed matches or a measure of missing area. Without an area threshold, a matching room with no area remains a match and contributes to the group's missing count, not its unassessed list.

## Independent checks

Run `mise exec -- bun run test src/model/uncertainty.test.ts`. Expectations come from the [controlled key](../fixtures/controlled/KEY.md), varied with in-memory records.

- Meeting rooms above 20 m²: ground `#30` lists no matches and nothing unassessed. Upper `#40` has `#103` and Maple `#104` for `area`. Unassigned is empty.
- Missing and conflicting use on `#101` and `#102` appear under `#30` for `use` even though the floor has no matches.
- With Maple's containment removed, it moves to the unassigned bucket. Furniture `#301` and `#302` show `property` under unassigned and `#30`.
- A zero area on `#104` excludes it. The total stays 60 m² with nothing missing.
- Mixed methods on `#103` give `method` for `#103`, `area` for `#104` and `use` for `#102`, and keep `#101` excluded.

With the [Nordic export](../fixtures/office/reconciliation.md), run `STRATA_OFFICE=1 mise exec -- bun run test src/model/office.test.ts`. The 63 unresolved uses belong to Basement (12), Level_01 (28), Level_02 (5), Level_03 (6), Level_04 (6) and Level_05 (6). Compare exact IDs against each storey's STEP aggregation. None of these 63 represents a missing area.

## Compare storeys

Group rooms by storey in Find to compare known areas and inspect the matches and unresolved candidates on each level. The comparison uses the same query report, one level per storey in scope plus the unassigned bucket, and the leading storey IDs.

- **Each level.** Matches, matched IDs, known subtotal, missing count and unassessed candidates with their reason. The subtotal is null when no match on that level has a comparable area. A recorded zero is a known subtotal of 0.
- **Ranking.** Compare the unrounded known subtotals exactly, with no tolerance. Return every storey tied for the largest. Matches without area count as missing and do not change the known subtotal. Unassessed candidates are listed, not ranked.
- **No conclusion.** No leaders when no storey has a known subtotal: no matches, only missing areas, mixed measurement methods, or an absent or ambiguous storey. Choosing a method restores the ranking.
- **Unassigned never leads.** Its subtotal is reported, but location is unknown, so it is not a storey.

Run `mise exec -- bun run test src/model/comparison.test.ts`. Expectations come from the controlled key: above 20 m², upper `#40` leads with 21 m² and Maple `#104` unassessed. Varying Maple's area to 18 m² ties both floors at 39 m²; 18.000000001 m² breaks the tie. On the Nordic export, Level_04 `#150165` is the single leader and the nine matched IDs and subtotals match each storey in the key.
