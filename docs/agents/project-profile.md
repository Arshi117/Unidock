# Project profile

verified: 3fe3326 (2026-12-22, UD-06)

Facts only, each with its source; what is not known yet goes under Unknowns. Rules live in AGENTS.md and the docs it routes to.

## Identity
- Project name: Unidock; what it is goes in the first intent doc (source: owner, 2026-12-17)
- Task-ID prefix: `UD`, fixed (source: owner's choice, 2026-12-17, UD-01)

## Stack
- Accepted, not scaffolded yet; no app code: a browser extension in TypeScript with WXT, React and Dexie (source: D-03 to D-05 in the [architecture](../architecture/2026-12-25-architecture-v1.md))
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
- Main path, where these user-level skills are installed: clarify-intent → product-design (product doc) → finished mocks of every screen and state, approved by the owner (product-design, last step) → system-architecture → code (prototype for what only an experiment can settle). Small changes skip them.

## Unknowns
- Whether exam dates can be read from Allocate+: no exams were published to read (source: [probe](../architecture/prototype/2026-12-17-lms-access.md) E6)
- Whether sending done and read marks works on Monash's Moodle and Ed: never tried (source: P-15, P-06 in [product v4](../product/2026-12-25-product-v4.md))
- Whether a working Leganto reading list can be read: every link tried was unavailable (source: probe E7)
- Whether Monash and Ed accept Unidock, and what the terms not yet read say (source: [terms and privacy check](../research/2026-12-19-terms-and-privacy.md))
