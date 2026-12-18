# Project profile

verified: 2026-12-18 (UD-02)

Facts only, each with its source; what is not known yet goes under Unknowns. Rules live in AGENTS.md and the docs it routes to.

## Identity
- Project name: Unidock; what it is goes in the first intent doc (source: owner, 2026-12-17)
- Task-ID prefix: `UD`, fixed (source: owner's choice, 2026-12-17, UD-01)

## Stack
- Not chosen; no app code yet. Accepted choices will be in `docs/architecture/` (source: UD-01)
- Repo tools are Python 3 scripts run with `python3` (source: checked 2026-12-17)

## Commands
- check (the one entry): `python3 scripts/check.py`; runs document-authority and repo-hygiene (source: scripts/check.py)
- claim a task ID: `python3 scripts/task_id.py claim --title … --slug … [--branch-prefix …]` (source: scripts/task_id.py)
- build and test: none until app code exists (source: repo tree 2026-12-17)

## Conventions
- language: owned by [document-governance.md](document-governance.md); commits and branches: owned by [planning.md](planning.md); base branch `main`

## Delivery
- remote: origin https://github.com/Arshi117/Unidock (public) (source: gh repo create 2026-12-17)
- license: MIT (source: owner's choice 2026-12-18, `LICENSE`); CI, release, deploy: none yet (source: repo tree 2026-12-18)

## Skill applicability
- Main path, where these user-level skills are installed: clarify-intent → product-design → system-architecture (prototype for what only an experiment can settle). Small changes skip them.

## Unknowns
- Intent (R-01 to R-14) and product (P-01 to P-13) docs exist on the owner's computer but are not committed; what goes public is undecided (source: [docs/README.md](../README.md), 2026-12-18)
