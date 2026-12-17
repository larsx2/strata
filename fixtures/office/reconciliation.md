# Office answer keys · second review, 2026-12-16

**Nordic LCA qualifies for the recorded-use question.** Nine spaces on three storeys have recorded meeting use and net floor area strictly above 20 m². **DigitalHub qualifies only for a confirmed name search.** Its four matching names are not evidence of use.

## How to reproduce the review

From `fixtures/office`, use `sh fetch.sh nordic` and `sh fetch.sh digitalhub` to obtain or check the pinned exports. Both declare IFC4. The SHA-256 values computed on the IFC bytes matched the respective keys:

- `ARK_NordicLCA_Office_Concrete_BuildingPermit_Archicad.ifc` — `fc55a20495e3298b3d88840eabc61b6cc1b6bc35af5fd236d2527ac15523b1c7`
- `DigitalHub_FM-ARC_v2.ifc` — `19d7d02d53c2b88e86890ee236297b12bbb0f7748030cd32ff6a22762e9966bb`

I indexed the local STEP lines by record number using Python's standard library, independently of Strata, the key generator and the JSON results. For these two files each entity occupies one line. For a smaller manual trace, start with:

```sh
rg '^#(66483|164290|245595|66484|164293|251617|329003|71566|30387|267817|77800|188371|267831)=' ARK_*.ifc
rg '^#(271175|6275|272950|6278|6319|6353|6357|6299|6297|6292)=' DigitalHub_FM-ARC_v2.ifc
```

1. Enumerate `IFCSPACE(` occurrences, not types. Join each to its parent via `IfcRelAggregates.RelatedObjects`, never by room number, name or placement. Each space has exactly one storey in these exports.
2. Follow `IfcRelAssociatesClassification` and `IfcRelDefinesByType` separately. Inspect the type's property sets and the occurrence's `IfcRelDefinesByProperties` links. Use only recorded use for the functional question.
3. For each candidate, follow the latter links to `IfcElementQuantity` named `Qto_SpaceBaseQuantities`, then to `IfcQuantityArea` named `NetFloorArea`. The unit field is `$` throughout, so use the project's area unit. Do not sum a second quantity just because `GrossFloorArea` has the same value.
4. Parse the STEP area tokens and JSON numbers as decimal values, compare before rounding and sum by storey ID. Compare the complete unordered rows, exclusions, unknowns and grouped totals with the keys. The results below are source expectations, not observations of the application.

## Nordic LCA · [expected.json](expected.json)

Project `#1` → assignment `#4` → `#12` metres and `#15` square metres. Building aggregation `#61019` lists nine storeys. The same **29** spaces are identified by all three paths:

- Classification association `#66483` → reference `#164290`, code `21-04`, `Kokoustila | KOKOUS` → system `#245595`, `RAVA3Pro tilatyypit` v1.1. The reference describes a space designed for meetings, negotiations, training and similar group activities.
- Type relationship `#66484` → `IfcSpaceType #164293` → `FI_Laajuustieto #251617` → `Tyyppi #329003`, `Kokoustila | KOKOUS`.
- Occurrence property `Pset_SpaceOccupancyRequirements.OccupancyType = 0400-21-04`. The property ID varies per occurrence. `LongName = MEETING` agrees but was not the criterion.

| Storey · elevation (m)                 | Space aggregation |  Spaces | Unknown use | Meeting | Above 20 m² · STEP IDs                 |         Matched net m² |
| -------------------------------------- | ----------------- | ------: | ----------: | ------: | -------------------------------------- | ---------------------: |
| `#150076` Foundations · 49.07          | —                 |       0 |           0 |       0 | —                                      |                      0 |
| `#150078` Basement · 51.7              | `#62813`          |      50 |          12 |       0 | —                                      |                      0 |
| `#150083` Level_01 · 55.5              | `#66476`          |      78 |          28 |      10 | —                                      |                      0 |
| `#150102` Garage_02 · 58.9             | —                 |       0 |           0 |       0 | —                                      |                      0 |
| `#150109` Level_02 · 59.7              | `#71566`          |      48 |           5 |       6 | `#30387`, `#30418`                     |      45.11492399999968 |
| `#150150` Level_03 · 63.65             | `#91058`          |      53 |           6 |       6 | `#44594`, `#44633`, `#46158`           |      65.49918000000751 |
| `#150165` Level_04 · 67.65000000000001 | `#129424`         |      53 |           6 |       7 | `#54266`, `#54277`, `#54432`, `#54506` |      94.28038717447550 |
| `#150174` Level_05 · 71.92             | `#138726`         |      22 |           6 |       0 | —                                      |                      0 |
| `#150196` Roof · 75.92                 | —                 |       0 |           0 |       0 | —                                      |                      0 |
| **All**                                |                   | **304** |      **63** |  **29** | **9 matches**                          | **204.89449117448269** |

The other 212 classified spaces have different uses. The 63 spaces without this classification or occupancy evidence have generic `Yleinen` types `#157739` or `#175889`. Their largest net area is 1.767145867644267 m² (`#58443`), so none could clear the threshold. Unknown use is not a missing area.

All 29 meeting spaces have a net quantity; their unfiltered total is 434.376603673860515 m². Twenty fail the threshold, none equal 20 and none lack area. The closest miss is `#54356` at 19.98011199999928 m²; the smallest match is `#54506` at 20.23345600000853 m². All 29 have tessellated `Body` representations with `IfcPolygonalFaceSet` items.

**Comparison:** No discrepancies in the nine matching or 20 excluded rows, including STEP ID, GlobalId, both names, storey ID, occupancy property ID, quantity set ID, quantity ID and source value. All 63 unknown-use IDs, zero area omissions, three nonempty groups and the grand total agree.

## DigitalHub · [digitalhub.json](digitalhub.json)

Project `#127` → assignment `#109` → `#43` metres and `#44` square metres. All 64 spaces have generic `.SPACE.` occurrences, `.NOTDEFINED.` types without assigned property sets and no classification association. `Pset_SpaceCommon` supplies `IsExternal` and `Reference`, not occupancy. None of the other attached properties establishes meeting use. A functional query requires clarification, not a zero count.

After confirming **names containing `Konferenzraum`**, search `LongName` (also `ID-Daten.Name`), not the numbered `IfcSpace.Name` alone. Storey `#157` B01_OKRD at −3.37 m (`#271131`, 12 spaces) and `#163` E00_OKRD at −0.15 m (`#271146`, 26 spaces) have no hits. All four occur on `#169` E01_OKRD at 3.75 m (`#271175`, 26 spaces).

| Space · Name   | LongName        | Name property | Relationship → set → net quantity |           Net m² |
| -------------- | --------------- | ------------- | --------------------------------- | ---------------: |
| `#6275` · 2-2  | Konferenzraum 2 | `#6319`       | `#6299` → `#6297` → `#6292`       | 21.3165000000005 |
| `#7658` · 2-3  | Konferenzraum 1 | `#7702`       | `#7682` → `#7680` → `#7675`       | 21.8700000000005 |
| `#8004` · 2-12 | Konferenzraum 4 | `#8048`       | `#8028` → `#8026` → `#8021`       | 21.3165000000008 |
| `#8119` · 2-11 | Konferenzraum 3 | `#8163`       | `#8143` → `#8141` → `#8136`       | 21.8700000000007 |

**Comparison:** All four rows including GlobalIds match. Storey `#169` and whole-model total: **86.3730000000025 m²**. No threshold exclusions or missing areas among the four. The other 60 fail the name filter, including event room `#2822` and seminar rooms `#6736` and `#6851`. Each match has a swept-solid body. This export cannot demonstrate matching recorded uses across multiple storeys.

## Controlled office · [design key](../controlled/KEY.md)

The initial window points `#560` and `#570` contained invalid STEP decimals (`-2.2.`). The corrected file passed `shasum -a 256 -c office.ifc.sha256` in `fixtures/controlled` (SHA-256 `8a583ee2e884c037c59dc5d7f62cba90e93e6db80f354b07de69047af5201750`). No design-key discrepancies remain.

- `#402` assigns meeting use to four spaces. `#52` groups `#101` and `#102` at 0 m: 19 + 20 = 39 m². `#53` groups `#103` and `#104` at 4 m: `#431` explicitly uses `#8`, so 21,000,000 mm² = 21 m²; `#104` has no area quantity. Only `#103` passes. The known subtotal is **60 m², one omission**. Both `#101` and `#103` are named Cedar.
- Two windows `#201` and `#202` share solid `#551` at lower elevations 1 and 5 m. Two furniture occurrences exercise opposite cases: `#301` has a shape but no spatial assignment; `#302` belongs to `#30` but has no representation.

This is a source-data review. It does not establish redistribution rights, browser rendering or pickability, manual/assistant parity, storey separation, focus or reset. Those require separate evidence under the [office specification](../../specs/004-office.md).
