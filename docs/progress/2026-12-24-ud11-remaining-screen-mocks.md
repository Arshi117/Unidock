---
type: progress
status: done
date: 2026-12-24
task: UD-11
scope: Finished mocks of every screen in every state, and the intent, product, screen and style documents that follow from them
topics: [design, mocks, grades, support, units, icons]
---

# UD-11 · Mocks of the remaining screens

## What was done

- [Mock of all screens](../product/design-explorations/2026-12-24-all-screens-mock.html): eleven screens that link to each other, each in its states, with made-up data in a normal week, the fullest, one with everything handed in and an empty one; two window sizes, day and night. For each new screen several arrangements were compared and the owner picked one. Owner's last word on the screens: "可以定稿" (2026-12-24).
- Approved by the owner 2026-12-24 ("批准，确认 R-15 到 R-18"), each with a list of its changes at the top:
  - [intent v3](../intent/2026-12-24-intent-v3.md): R-15 to R-17 without hidden units; new R-18, links to the university's student services;
  - [product v3](../product/2026-12-24-product-v3.md): new P-23 (marks with their worth and a running course total) and P-24 (Student support); changes to P-03, P-05, P-11, P-14, P-15, P-16, P-18, P-19, P-22 and PN-09;
  - [experience spec v3](../product/exp-spec/2026-12-24-v3-screens.md): new S-10 Student support, S-11 Manage units and G-11, a dropped unit;
  - [visual style v3](../product/design-decisions/2026-12-24-visual-style.md): hand-drawn icons, no faint lines, no arrow signs, smoother folding.
- Hard gate H-01 now allows links to the university's own student services (owner, 2026-12-24: "可以").
- Two questions found while drawing were answered the same day: a dropped unit leaves with its deadlines and one notice says so ("可以", P-18 rule 5); every unit has a unit code ("一门课肯定会有课号的", PQ-07).
- The four v2 documents are marked superseded. [Document governance](../agents/document-governance.md) has a row for mocks and style studies.
- Owner sign-off: "UD-11 完成" (2026-12-24)

## Problems met

- Problem: the product-gates check failed as soon as two versions of the product document existed: every decision was "defined twice".
  - Status: solved.
  - How it was solved: the check skips documents whose frontmatter says `status: superseded` ([validation](../agents/validation.md)). Tried with a record taken out: it still fails then.
- Problem: P-15 keeps a deadline that disappears from Moodle, so a dropped unit would have stayed overdue for good.
  - Status: solved on paper.
  - How it was solved: P-18 rule 5, with the owner's word. Whether Moodle and Ed really take a dropped unit off the student's list is not known.
- Problem: v2 said a deadline can be marked done (A-04), while P-15 allows it only where Moodle or Ed does. Left open by UD-10.
  - Status: solved.
  - How it was solved: A-04 in the experience spec v3 follows P-15.
- Problem: a few automated tests reported faults that were not there: the Tab test pressed too few keys, two click tests shared one browser space, and support links opened real tabs that stalled the press test.
  - Status: solved.
  - How it was solved: more key presses, one test at a time in a space, and new tabs held back; all passed when rerun.

## Evidence / checks

- 170 page states, each at 1440 x 860 and 1280 x 720, day and night: text contrast at least 4.75, control edges at least 3.31, focus ring at least 4.59; nothing runs out of its box; Tab reaches every control.
- Every control was clicked and did something. The press was measured by mouse and keyboard on six screens.
- Every interface text quoted in the documents was compared with the mock.
- `python3 scripts/check.py`: all 4 checks passed.
- Not checked: a screen reader, zoom to 200%, windows narrower than 800 px, the interface in Chinese (not drawn), real students.
- Skipped steps of the design method: no scoring of options, because the owner chose directly, and no comparison with competitors' screens.

## Still open

- Unproven against the hard gates: P-03, P-04, P-06, P-09, P-15 and P-23. Moodle's percentages for grades were never seen: the units read so far showed none.
- The 38 addresses under Student support were not opened. A Monash notice says my.monash, which holds one of them (WES), was replaced. Each must be opened before release.
- The interface in Chinese (P-07) has no mock.

## Next step

Architecture (system-architecture): the simplest stack that keeps the promises and can build these mocks.
