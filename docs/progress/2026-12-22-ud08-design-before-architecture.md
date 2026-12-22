---
type: progress
status: done
date: 2026-12-22
task: UD-08
scope: Put finished mocks between the product doc and the architecture on the main path
topics: [docs, design, workflow]
---

# UD-08 · Add the finished design step before architecture

- Owner sign-off: "完成" (2026-12-22)

## What was done

Owner: "两处都改" (2026-12-22), after seeing the whole workflow drawn from the course notes.

- [Project profile](../agents/project-profile.md): the main path now has finished mocks of every screen and state, approved by the owner, between the product doc and the architecture.
- [Current status](current-status.md): the present stage is design; the next step is the layout and mocks, and architecture comes only after them.
- Outside this repo, in the owner's user-level skills: product-design ends with finished mocks, system-architecture stops when they are missing, and init-project's templates name the step for new projects.

## Problems met

- Problem: every status note since UD-01 named architecture as the next step, although only the visual style was decided (P-11) and the layout was left to "the later design step", which no task owned.
  - Status: solved.
  - How it was solved: the main path had been copied from init-project's template, which left the step out; both the copy and the template are fixed.

## Evidence / checks

- `python3 scripts/check.py`: passed (document-authority; repo-hygiene).
- init-project's own test in a scratch folder, "not now" path: render, check, commit, claim an ID, check again, the 61-line profile fails, a second render is refused.
- Not checked: the changed skills on a real design or architecture task.

## Still open

- The [intent doc](../intent/2026-12-17-intent-v1.md) header still says "Next step: architecture". It is a confirmed document and was left as it is; current status owns the next step.
- No record of a look at similar products. It fits the start of the design work.

## Next step

Several clearly different layouts for Today (S-03) for the owner to choose from (product-design).
