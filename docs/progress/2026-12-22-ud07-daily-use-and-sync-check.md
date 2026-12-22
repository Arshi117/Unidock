---
type: progress
status: in progress
date: 2026-12-22
task: UD-07
scope: Add product decisions P-16 to P-21 and their screen states for daily use and sync checking
topics: [product, sync, deadlines]
---

# UD-07 · Product decisions for daily use and sync checks

## What was done

- Five situations the product docs did not cover were put to the owner with a proposal each: time zones, shared computers, new semesters, lost or full storage, missed deadlines. Owner, 2026-12-22: "可以可以" to each.
- The owner asked for one more: a check at each sync that finds items not synced and repairs them.
- [Product v1, daily use](../product/2026-12-22-product-v1-daily-use.md): P-16 to P-21, PN-12 (no password lock), PN-13 (no backup file), build order, and acceptance with how each is checked.
- [Daily-use states](../product/exp-spec/2026-12-22-v1-screens-daily-use.md): G-08 to G-10, A-14 to A-16, changes to six screens.
- Both drafts approved: "写进仓库". The two approved documents they add to got one pointer line each; their text is unchanged. [docs/README.md](../README.md) lists the new documents.

## Problems met

None.

## Evidence / checks

- `python3 scripts/check.py`: passed (document-authority; repo-hygiene).
- Read in Moodle's public 4.5 source: calendar and course dates are integer timestamps; the section list's activity entries carry no "last changed" time.
- Not checked: the time zone of dates in Monash's page text, how Ed and Allocate+ write times, whether Monash's course end dates are right. Nothing was read from the owner's accounts.
- Not checked: that the sync check works; there is no app code.

## Still open

- The checks on real pages listed above, before P-16 and P-18 are built.
- UD-06 also edits current status; merging the second of the two needs that conflict resolved by hand.

## Next step

The architecture doc (system-architecture), which now also has to cover a result per item, data tied to an account, and storage size per unit.
