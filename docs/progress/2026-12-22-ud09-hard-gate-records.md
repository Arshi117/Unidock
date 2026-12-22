---
type: progress
status: in progress
date: 2026-12-22
task: UD-09
scope: Unidock's own hard gates, a record against them for every product decision, and a check that enforces it
topics: [gates, product, validation]
---

# UD-09 · Hard gates recorded for every product decision

## What was done

Owner: "四处都改" (2026-12-22), after asking why only P-02 and P-03 had a hard-gate record.

- [Document governance](../agents/document-governance.md), Hard gates: what a hard gate is, and one record per decision naming the gates it touches. AGENTS.md has the route.
- `scripts/check_product_gates.py`, part of `scripts/check.py`: refuses a decision without a record ([validation](../agents/validation.md), product-gates). P-01 to P-22 are in its baseline until their records are approved.
- Outside this repo, in the owner's user-level skills: product-design first writes the project's own list of gates, then holds every decision against it; init-project's templates carry the rule and the check.
- Owner decisions, 2026-12-22: the eight hard gates ("对，就按这 8 条") and their letter H-.

## Problems met

- Problem: 20 of 22 decisions were approved without a hard-gate record.
  - Status: solved for new decisions; the records for P-01 to P-22 are a draft.
  - How it was solved: the skill asked for a record only when options were scored, P-14 to P-22 were added without loading the skill, and no check noticed. All three are changed.
- Problem: the first table had one cell for each of six headings and no actual gates. The owner asked: "你确定这些是硬门，而不是需求吗？"
  - Status: solved.
  - How it was solved: the gates are now eight concrete lines; facts nobody has tried moved to a list of their own.

## Evidence / checks

- `python3 scripts/check.py`: passed (document-authority; product-gates; repo-hygiene).
- product-gates against 18 made-up inputs, good and bad: all as expected. With the draft in place, 22 records against 8 gates and no failure.
- init-project's own test in a scratch folder: render, check and claim an ID passed, and a decision without a record was refused.
- Not checked: the changed skills on a real design task.

## Still open

- Draft, not in the repo until the owner approves it: the hard gates H-01 to H-08, the records of P-01 to P-22, and a change to P-18. As approved, P-18 crosses H-03: an Ed deadline in a completed or hidden unit would not be shown.
- After approval: write it to `docs/product/`, add the change to the daily-use product doc and experience spec, and empty the check's baseline.

## Next step

The owner's answer on the draft. After this task: several clearly different layouts for Today (S-03), each held against the hard gates.
