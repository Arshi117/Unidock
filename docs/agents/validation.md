# Validation

Which checks exist, how to run them, what each one proves, and how evidence is chosen and reported. AGENTS.md links here for selecting, running, adding or repairing checks and for accepting a claim that something works.

## The one entry

`python3 scripts/check.py` runs every check below, in order, and stops at the first failure. "Checked" means this command passed.

- It holds only checks that pass today: a check that is red from day one teaches everyone to ignore red.
- A check that cannot pass yet goes under Not yet, with why and when it will be added.
- It runs on this computer. CI only when the owner asks for it, and CI then runs this same command.
- When the stack is chosen, its format, type and test commands join `scripts/check.py` and get an entry here.

## Checks

Each check is listed as: name, command, what it proves, when to run it.

### document-authority

- Command: `python3 scripts/verify_ai_document_authority.py` (exit 0 = pass)
- Proves:
  - every relative link and backticked repo path in AGENTS.md, `docs/agents/*.md`, and DESIGN.md and `docs/design/*.md` once they exist, points at a file that exists;
  - `CLAUDE.md` only imports AGENTS.md;
  - every `docs/agents/*.md` and `docs/design/*.md` file is reachable from AGENTS.md by following links through those files (it need not be linked from AGENTS.md directly);
  - AGENTS.md stays within its size cap (4500 bytes), so detailed rules move down instead of piling up in the root;
  - `docs/progress/current-status.md` stays a short snapshot (sections in order, line and item limits, links exist; rules in [planning.md](planning.md), Current status);
  - the project profile stays a fact sheet: at most 60 lines, with a `verified:` line.
  - every decision document and progress record starts with valid frontmatter ([document-governance.md](document-governance.md), Frontmatter): its keys, type, status, date, task and supersedes links; files in its baseline (written before UD-05) are skipped.
- Static discovery evidence only: it does not prove that a host loads these files.
- Run: after creating, moving, renaming or deleting a doc, after editing AGENTS.md or `docs/agents/`, and after updating `docs/progress/current-status.md`.

### finished-docs

- Command: `python3 scripts/check_finished_docs.py` (exit 0 = pass)
- Proves: no finished document in `docs/intent/`, `docs/product/`, `docs/architecture/`, `docs/research/` or `docs/progress/` was edited, deleted, moved or set back since it was finished, compared with `main` and with this branch's own commits; marking it superseded is allowed ([document-governance.md](document-governance.md), Finished documents).
- Does not see: an edit already committed on `main`.
- Run: after changing anything in those folders.

### product-gates

- Command: `python3 scripts/check_product_gates.py` (exit 0 = pass)
- Proves: every P- decision in `docs/product/`, leaving out documents marked `status: superseded`, has exactly one record, naming existing hard gates (or `none`) and a result that says `pass:` or `unproven:` with something after it ([document-governance.md](document-governance.md), Hard gates). Decisions in its baseline are named in the output as having no record yet.
- Does not prove: that a judgement is right, that no touched gate was left out, or that a changed decision was judged again; the owner sees those when approving.
- Run: after adding or changing a product decision.

### repo-hygiene

- Command: `python3 scripts/check_repo_hygiene.py` (exit 0 = pass)
- Scope: tracked files plus staged new files, so stage a new file before running the check and committing it. Untracked files outside `docs/` are skipped.
- Proves:
  - no file in `docs/` is left neither committed, staged nor git-ignored (drafts live outside the repo until approved, so such a file is a document nobody committed or asked about);
  - no forbidden file types (env files, keys, certificates, logs, archives, browser captures, databases);
  - no personal machine paths, private email addresses (GitHub noreply allowed), tokens or private keys;
  - every relative Markdown link resolves and does not point at a git-ignored file (such a link works locally but breaks on GitHub).
- Does not prove: that no private study data (grades, unit codes, names in plain words) is committed; that still needs the owner's answer ([document-governance.md](document-governance.md), Public or private).
- Run: before every commit.

## Not yet

- Build, format, type and test checks: there is no app code (source: repo tree, 2026-12-17). The stack is accepted ([architecture](../architecture/2026-12-25-architecture-v1.md)); they are added when it is scaffolded.

## Repairing checks

A check your change breaks is repaired in the same branch. Separate repair work is only for failures that already occur on `main`.

## Evidence

- Select evidence for the actual claim. Report checks that were not run and physical limits.
- Do not turn simulated input, mocks or sample data into evidence of real-world behavior.

## Test data

Owner, 2026-12-22: made-up test data, and the owner's own account may be used too.

- **Made-up set**: committed, and written task by task: each task first writes the cases its own tests need, then its code (owner, 2026-12-25, UD-13). By the time a screen is finished, the set covers every case the experience spec's "Accepted by" column names for it. Automated tests use only this set. Names, unit codes, texts and grades are invented, never copied from an account.
- **Saved page layouts**: a parser test may keep the structure of a real Moodle page once every text, ID, link and token in it has been replaced.
- **The owner's account**: for checks by hand on the real sites, read-only. What it returns stays on the owner's computer in a git-ignored place; records hold the result, not the data. Sending a done or read mark still needs the owner's yes each time.

## Working on failures

- Persist toward the outcome, not a failing method. Retry only with changed evidence, state or hypothesis.
- Never reset data or devices, clear caches or reinstall as a generic recovery.
- Monitoring uses explicit waits; stop at the condition, the deadline or the blocker.
- Use native paths and tools; prefer `rg` for search.
