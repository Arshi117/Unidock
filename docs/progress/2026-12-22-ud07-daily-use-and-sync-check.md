---
type: progress
status: done
date: 2026-12-22
task: UD-07
scope: Add product decisions P-16 to P-22 and their screen states for daily use, sync checking and problem reports
topics: [product, sync, deadlines]
---

# UD-07 · Product decisions for daily use and sync checks

- Owner sign-off: "都完成" (2026-12-22)

## What was done

- Five situations the product docs did not cover were put to the owner with a proposal each: time zones, shared computers, new semesters, lost or full storage, missed deadlines. Owner, 2026-12-22: "可以可以" to each.
- The owner asked for one more: a check at each sync that finds items not synced and repairs them.
- [Product v1, daily use](../product/2026-12-22-product-v1-daily-use.md): P-16 to P-22, PN-12 (no password lock), PN-13 (no backup file), build order, and acceptance with how each is checked.
- [Daily-use states](../product/exp-spec/2026-12-22-v1-screens-daily-use.md): G-08 to G-10, A-14 to A-17, changes to seven screens.
- Both drafts approved: "写进仓库". The two approved documents they add to got one pointer line each; their text is unchanged. [docs/README.md](../README.md) lists the new documents.
- After a second look at the docs against the course notes, the owner agreed ("可以") to a problem report the student copies (P-22) and to made-up test data; the owner's own account may be used for checks too ([validation.md](../agents/validation.md), Test data).
- [Probe E8](../architecture/prototype/2026-12-22-moodle-dates.md), read-only in the owner's own session: page dates use the zone of the Moodle account; course end dates are mostly empty; an assignment can have two calendar dates.
- P-18 changed because of E8. Owner: "让使用者自己去分就好了". The student sorts units; Unidock never moves one. All four documents approved: "写进仓库".

## Problems met

- Problem: P-18 was approved with a rule based on course end dates before anyone had checked that Monash fills them in.
  - Status: solved.
  - How it was solved: E8 showed they are mostly empty; the student sorts units instead.

## Evidence / checks

- `python3 scripts/check.py`: passed (document-authority; repo-hygiene).
- Read in Moodle's public 4.5 source: calendar and course dates are integer timestamps; the section list's activity entries carry no "last changed" time.
- E8 sent only reads and opened no single activity.
- Not checked: how Ed and Allocate+ write times; a deadline still to come; a Moodle account whose zone differs from the computer's.
- Not checked: that the sync check works; there is no app code.

## Still open

- When v1 should be ready: dates were proposed to the owner in chat and not decided.
- The made-up test data set does not exist yet.
- UD-06 also edits current status; merging the second of the two needs that conflict resolved by hand.

## Next step

The architecture doc (system-architecture), which now also has to cover a result per item, data tied to an account, storage size per unit, and a report built only from a fixed list of fields.
