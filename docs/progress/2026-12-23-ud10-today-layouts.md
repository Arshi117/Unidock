---
type: progress
status: done
date: 2026-12-23
task: UD-10
scope: The layout of Today (S-03), picked by the owner from several, and visual style v2 (P-11) with the side panel and the press feel
topics: [design, today, mocks, style]
---

# UD-10 · Today layouts

## What was done

- Several clearly different layouts for Today were drawn and held against the hard gates; the owner compared them step by step and picked:
  - arrangement: what is due in one large panel on the left; unread announcements, new grades and new materials in three separate panels on the right;
  - side panel: sources and a grouped menu side by side ("用它，加风格"), chosen over a top menu and a single column;
  - press feel: a small shrink with a weak spring ("用回弹弱");
  - the whole screen: "定了" (all 2026-12-23).
- [Today mock](../product/design-explorations/2026-12-23-today-mock.html): the picked screen with made-up data, in a normal week, the fullest week (eight units), an empty one and with Moodle signed out; two window sizes, day and night.
- [Visual style v2](../product/design-decisions/2026-12-23-visual-style.md) (P-11), approved by the owner 2026-12-23 ("批准，写进去"). It replaces the version of 2026-12-17, which is marked superseded. Its four changes are listed at its top.
- Owner sign-off: "UD-10 完成" (2026-12-23)

## Problems met

- Problem: the first styled mocks looked good, but the kinds of content felt messy together.
  - Status: solved.
  - How it was solved: the arrangement was settled first on grey wireframes without any style, then the style was put back on.
- Problem: the approved P-11 did not match the picked screen in two places nobody had noticed: it put announcements on the timeline and asked for bent glass edges.
  - Status: solved.
  - How it was solved: found by reading P-11 line by line against the mock; both are changes in v2 that the owner saw before approving.
- Problem: on a slow computer a quick click did not show the whole press.
  - Status: solved in the mock.
  - How it was solved: the piece comes back only after the shrink has been shown, measured on the movement itself and not on the clock.
- Problem: the automated press test stopped halfway in a few runs.
  - Status: open; the cause was not found.
  - How it was solved: not solved. The same test passed when rerun, and a version that reports whether the page still answers never caught a stop.

## Evidence / checks

- Mock, measured in light and dark, both window sizes and all four content states: text contrast at least 4.66, control edges at least 3.28, focus ring at least 5.05 except one spot (visual style v2, Hard gates). Every control was reached with Tab and every item opened.
- Press: by mouse in the normal and the fullest week, each piece tested shrank to 97% and came back, and nothing around it moved; by keyboard on five kinds of piece; with reduce motion on, nothing changed size.
- `python3 scripts/check.py`: passed (document-authority; finished-docs; product-gates; repo-hygiene).
- Not checked: a screen reader, zoom to 200%, real students, eight units together with Moodle signed out, and the comparison with competitors' screens with the labels hidden.

## Still open

- P-11 stays unproven against H-06: one of nine screens has been measured.
- "The same side panel on every screen" is drawn on Today only; the material viewer (S-07) may need the width.
- S-03 and A-04 say a deadline can be marked done, while P-15 allows no Done button on an assignment, quiz or Ed lesson. The mock follows P-15; the next experience spec version needs a line.
- `docs/product/design-explorations/` has no row in the Types table of [document governance](../agents/document-governance.md), and mocks have no named place.
- Menu entries, search and "Sync now" are pictures in the mock; they do nothing yet.

## Next step

Mocks of the other screens (S-01, S-02, S-04 to S-09) and of the remaining states of S-03, in this style.
