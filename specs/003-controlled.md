# 003 · Controlled office

Use a [synthetic IFC4 office](../fixtures/controlled/office.ifc) to test [room area, occurrence and selection](../GLOSSARY.md) against a known design. Check the [real office export](004-office.md) separately.

- Four meeting spaces span two storeys. Compare net areas in m² after applying quantity overrides. Above 20 m², return `#103` alone and report `#104` as unknown. Without the threshold, report 60 m² known and one omission. Never derive the missing quantity from geometry.
- Focusing Cedar requires disambiguation by storey or ID. Two windows share geometry but must be independently selectable. An unassigned object stays unassigned; an object without geometry remains inspectable but cannot be framed.

Check the [design key](../fixtures/controlled/KEY.md) against the STEP records and verify the digest before comparing results. Reject a changed fixture until reconciled. Stream the window and space meshes with web-ifc and compare their occurrence IDs and placements, not just mesh counts.
