---
type: progress
status: in progress
date: 2026-12-25
task: UD-12
scope: The first architecture document, the change to an extension only, its own icon, and the documents and README that follow from it
topics: [architecture, extension, icon, readme, prototype]
---

# UD-12 · Architecture v1

## What was done

- Form chosen by the owner: an extension only, no website and no server ("只做插件", 2026-12-25), first given out on GitHub ("我们先放github吧"). It replaces "a website plus a browser extension" (R-04).
- Two experiments with a throwaway extension, both with the verdict "supports": [E9](../architecture/prototype/2026-12-24-video-in-extension-page.md), the three video players inside an extension page; [E10](../architecture/prototype/2026-12-25-extension-background.md), background reading, keeping data, opening quickly and signing Echo360 in, in Chrome.
- Written into `docs/` after the owner's "批准这些草稿" (2026-12-25):
  - approved: [product v4](../product/2026-12-25-product-v4.md), [experience spec v4](../product/exp-spec/2026-12-25-v4-screens.md), [visual style v4](../product/design-decisions/2026-12-25-visual-style.md); their v3 versions are marked superseded. Each lists its changes at the top;
  - as proposed at first: [intent v4](../intent/2026-12-25-intent-v4.md) with R-19, [architecture v1](../architecture/2026-12-25-architecture-v1.md) with D-01 to D-18, and a new [mock of all screens](../product/design-explorations/2026-12-25-all-screens-mock.html).
- Four numbered points were then put to the owner: confirm R-19; accept D-01 to D-18; the mock is final; the read-marks line in AGENTS.md may change. Answer: "四件都同意" (2026-12-25). So R-19 is confirmed and intent v3 superseded, D-01 to D-18 are accepted, the mock is final, and AGENTS.md names the first sync as the one exception. The line in AGENTS.md reaches other sessions only after the merge into `main`.
- The owner's answers on the product changes (2026-12-25): P-10 "不要，在后台续，页面可以不开"; P-12 "确认"; P-13, a grade without a time, "那就不写", read as: it is not pointed out as new; P-17, the words of P-06 and P-19, and P-03 "可以". On the first sync (P-06): "我感觉可以在该星期内的公告不显示已读，该怎么样怎么样，一周前的默认已读".
- Unidock's own icon, a sailing boat in three brush strokes: "6吧", after "感觉不好看，你参考一下梵高简笔画风格" and "好丑，不要有颜色". It is in `assets/icon/`.
- [README](../../README.md) and its Chinese version rewritten, following the order of the README of github.com/Nongfsq/ftop at the owner's request; the pictures in `assets/readme/` come from the mock. [Document governance](../agents/document-governance.md) has a row for `assets/`.

## Problems met

- Problem: E10 showed that the browser stops a long background run that only sends requests and saves.
  - Status: solved on paper.
  - How it was solved: each step of a sync makes one small extension call, and an alarm goes on after a stop (D-08).
- Problem: the rule "read marks come only from a press or from the site" (AGENTS.md) does not fit the owner's rule for the first sync.
  - Status: solved.
  - How it was solved: the exception is in P-06, D-10 and, with the owner's yes, AGENTS.md.
- Problem: product v4 was approved before R-19, on which it builds, was confirmed. The product-gates check allows only one product version in force, so v3 could not stay beside it.
  - Status: solved.
  - How it was solved: R-19 was confirmed the same day.
- Problem: two rounds of icons were turned down.
  - Status: solved.
  - How it was solved: a third round in black ink only.

## Evidence / checks

- `python3 scripts/check.py`: all 4 checks passed.
- Independent reviews: the drafts against the owner's decisions and each other, the mock against the experience spec, both READMEs against the documents, and the first-sync rule everywhere it is named. Every fault found was corrected; the corrections of the last round were not reviewed again.
- Mock: every state on the review bar draws without an error at two window sizes, day and night. Text contrast on the changed screens is at least 5.02, gradients not counted.
- Not checked: background reading and playing real recordings in Edge; renewing the Moodle sign-in from an inactive tab; a really full disk; a screen reader and zoom to 200%; how the README looks on GitHub itself.
- Skipped steps of the design method: no other layouts were drawn for the changed first page, which keeps its arrangement, and no options were scored where the owner chose directly.

## Still open

- Unproven against the hard gates: P-03, P-04, P-06, P-09, P-15 and P-23. Sending a done or read mark was tried on neither site (D-10, the least certain decision).
- Nothing is released before Monash and Ed have both answered in writing.
- Test browser profiles without any sign-in are left in the ignored `prototype/` folder and in the temp folder; deleting them needs the owner's yes.

## Next step

A separate task scaffolds the stack and adds its checks to `scripts/check.py`.
