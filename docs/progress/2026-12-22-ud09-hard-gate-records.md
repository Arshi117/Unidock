---
type: progress
status: in progress
date: 2026-12-22
task: UD-09
scope: Unidock's own hard gates, a record against them for every product decision, and checks that enforce that and keep finished documents unedited
topics: [gates, product, validation]
---

# UD-09 · Hard gates recorded for every product decision

## What was done

Owner: "四处都改" (2026-12-22), after asking why only P-02 and P-03 had a hard-gate record.

- [Document governance](../agents/document-governance.md), Hard gates: what a hard gate is, and one record per decision naming the gates it touches. AGENTS.md has the route.
- `scripts/check_product_gates.py`, part of `scripts/check.py`: refuses a decision without a record ([validation](../agents/validation.md), product-gates). P-01 to P-22 are in its baseline until their records are approved.
- [Document governance](../agents/document-governance.md), Finished documents, a red line in AGENTS.md and `scripts/check_finished_docs.py`: a finished document is never edited, a change is a new version (owner: "同意，加上旧文档保护，再写 v2 草稿给我看").
- Outside this repo, in the owner's user-level skills: product-design first writes the project's own list of gates, then holds every decision against it; init-project's templates carry both rules and both checks.
- Owner decisions, 2026-12-22: the eight hard gates ("对，就按这 8 条") and their letter H-.

## Problems met

- Problem: 20 of 22 decisions were approved without a hard-gate record.
  - Status: solved for new decisions; the records for P-01 to P-22 are a draft.
  - How it was solved: the skill asked for a record only when options were scored, P-14 to P-22 were added without loading the skill, and no check noticed. All three are changed.
- Problem: the first table had one cell for each of six headings and no actual gates. The owner asked: "你确定这些是硬门，而不是需求吗？"
  - Status: solved.
  - How it was solved: the gates are now eight concrete lines; facts nobody has tried moved to a list of their own.

- Problem: approved product and intent documents had been edited in place (UD-04 before their first commit, UD-07 after it), each time with the owner's yes to the content.
  - Status: solved for later changes; the old files stay as they are.
  - How it was solved: the owner's "已经标记为完成文件不要动" had been recorded only for adding frontmatter. Governance also said an accepted text is not edited, but nothing checked it, and product-design was not loaded. The rule is now one section, a red line and a check.

## Evidence / checks

- `python3 scripts/check.py`: passed (document-authority; finished-docs; product-gates; repo-hygiene).
- product-gates against 18 made-up inputs, good and bad: all as expected. With the draft in place, 22 records against 8 gates and no failure.
- finished-docs against 20 made-up cases and a scratch git repo: all as expected.
- The v2 drafts are built from the approved texts by a script; every old line not carried over word for word was read, and is a header or a change listed in the draft.
- init-project's own test in a scratch folder: render, check and claim an ID passed, and a decision without a record was refused.
- Not checked: the changed skills on a real design task.

## Still open

- Draft, not in the repo until the owner approves it: `2026-12-22-product-v2.md` and `2026-12-22-v2-screens.md`. They join v1 and its daily-use supplements, add H-01 to H-08 and the records of P-01 to P-22, and change P-18, P-03, P-14 and P-20: a completed or hidden unit is on no list and brings no reminder, and an empty list stays empty.
- R-05a in the confirmed intent doc says "all deadlines from all courses"; P-18 now leaves completed and hidden units out. The wording needs an intent v2 and the owner's confirmation.
- After approval: write both to `docs/product/`, mark the four old files superseded (their only edit), update the links in `docs/README.md`, the profile and current status, and empty the baseline of `scripts/check_product_gates.py`.

## Next step

The owner's answer on the two drafts. After this task: several clearly different layouts for Today (S-03), each held against the hard gates.
