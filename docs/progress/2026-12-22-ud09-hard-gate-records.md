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
- `scripts/check_product_gates.py`, part of `scripts/check.py`: refuses a decision without a record ([validation](../agents/validation.md), product-gates). Its baseline is empty: P-01 to P-22 have their records in product v2.
- [Document governance](../agents/document-governance.md), Finished documents, a red line in AGENTS.md and `scripts/check_finished_docs.py`: a finished document is never edited, a change is a new version (owner: "同意，加上旧文档保护，再写 v2 草稿给我看").
- Outside this repo, in the owner's user-level skills: product-design first writes the project's own list of gates, then holds every decision against it; init-project's templates carry both rules and both checks.
- [Product v2](../product/2026-12-22-product-v2.md) and [experience spec v2](../product/exp-spec/2026-12-22-v2-screens.md), approved by the owner 2026-12-23 ("写进项目"). They join v1 and its daily-use supplements, add H-01 to H-08 and the records of P-01 to P-22, and change P-18, P-03, P-14 and P-20: a completed or hidden unit is on no list and brings no reminder, and an empty list stays empty. The four old files are marked superseded, their only edit; links in the document index, the profile and current status follow.
- [Intent v2](../intent/2026-12-23-intent-v2.md): R-15, R-16 and R-17 replace R-05a (all deadlines), R-05c (new announcements) and R-14 (each exam), which spoke of every unit against P-18 and P-03. Nothing else in the requirements or non-goals changed; the change log of v1 stays in v1, and its name check moved to the risks. Asked "确认 R-15 到 R-17，并把需求文档 v2 写进项目吗？", the owner answered "确认 R-15 到 R-17" (2026-12-23) → all three confirmed.
- Owner decisions, 2026-12-22: the eight hard gates ("对，就按这 8 条") and their letter H-.

## Problems met

- Problem: 20 of 22 decisions were approved without a hard-gate record.
  - Status: solved; P-01 to P-22 have approved records, five of them unproven (P-04, P-06, P-09, P-11, P-15).
  - How it was solved: the skill asked for a record only when options were scored, P-14 to P-22 were added without loading the skill, and no check noticed. All three are changed.
- Problem: the first table had one cell for each of six headings and no actual gates. The owner asked: "你确定这些是硬门，而不是需求吗？"
  - Status: solved.
  - How it was solved: the gates are now eight concrete lines; facts nobody has tried moved to a list of their own.

- Problem: approved product and intent documents had been edited in place (UD-04 before their first commit, UD-07 after it), each time with the owner's yes to the content.
  - Status: solved for later changes; the old files stay as they are.
  - How it was solved: the owner's "已经标记为完成文件不要动" had been recorded only for adding frontmatter. Governance also said an accepted text is not edited, but nothing checked it, and product-design was not loaded. The rule is now one section, a red line and a check.

## Evidence / checks

- `python3 scripts/check.py`: passed (document-authority; finished-docs; product-gates; repo-hygiene).
- product-gates against 18 made-up inputs, good and bad: all as expected. With product v2 in the repo: 22 of 22 decisions held against 8 gates.
- finished-docs against 20 made-up cases and a scratch git repo: all as expected.
- The v2 documents were built from the approved texts by a script; every old line not carried over word for word was read, and is a header or a change listed in the draft.
- init-project's own test in a scratch folder: render, check and claim an ID passed, and a decision without a record was refused.
- Not checked: the changed skills on a real design task.

## Still open

- Five decisions are unproven against a hard gate (P-04, P-06, P-09, P-11, P-15); what has to be tried is in the record table and "Still to verify" of product v2.

## Next step

The owner's sign-off of this task. After it: several clearly different layouts for Today (S-03), each held against the hard gates.
