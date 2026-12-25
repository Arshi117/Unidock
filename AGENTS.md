# Unidock — Project Rules

Project facts (environment, commands, unknowns) are in `docs/agents/project-profile.md`; read it at session start.

This file holds only red lines and routes. Every detailed rule has one owner below; read only the route your task triggers. Precedence: the owner's current request > this file > project profile > skill defaults.

## Red lines

- Answer, review and research requests authorize inspection, not implementation. Authorized work continues through local edits, checks and commits without asking again for routine non-destructive steps.
- Ask the owner each time before: git push, adding or changing a remote, deploying or publishing, deleting files, rewriting history (rebase, reset --hard, force push), global installs, CI setup, and signing up for or calling paid APIs. A local commit authorizes none of these.
- Only the owner declares a task done; that sign-off also approves merging it into `main`, pushing `main` once a remote exists, and removing that task's worktree and merged local branch. Approving a draft, a merge or R-items is not sign-off ([planning](docs/agents/planning.md), Task lifecycle).
- Before committing anything that may be private (real people, real locations, account details, messages), ask the owner where it goes ([public or private](docs/agents/document-governance.md)). Never commit secrets (`.env`, API keys) or large generated files; extend `.gitignore` when a new kind appears.
- Preserve unrelated changes and user data. Read a file you did not create in this task before overwriting it. Never create a git repo inside this one.
- The stack and services are the accepted records in `docs/architecture/`. Do not add or change a language, framework, platform or external service yourself; propose it.
- An R item is confirmed only when the owner says "confirm R-xx to R-yy" / "确认 R-xx 到 R-yy" or names the IDs; build nothing on a draft item.
- Owner-facing docs (intent, product, plans, research) are shown as drafts and written only after approval. A finished document is never edited: a change is a new version ([rules](docs/agents/document-governance.md)).
- Chat history from other sessions is not a handoff source.

## Product invariants

What Unidock itself must never do; the owning items are in `docs/intent/` and `docs/product/`. A change that breaks one needs the owner's word first.

- Change nothing on Moodle, Ed or Allocate+ except the student's own done and read marks, each sent only on the student's own press (R-09, P-15, P-06).
- Never ask for, store or capture a Monash password or MFA code (N-02, PN-11).
- Only the extension, in the student's own browser, signs in to or reads the platforms; our servers never do (R-11).
- Student data stays on the student's device (P-02, R-10).
- Learning content only: from Ed threads and Moodle forums keep staff announcements only; never fetch private messages, chat or participant lists (N-05).
- Read and done marks come only from the student's own press or the state Moodle or Ed holds, never from opening or syncing; only the first sync starts announcements over 7 days old as read (P-06, P-15).

## Routes

| When | Read | Skip it and |
|---|---|---|
| Any task: ID, branch, commit, progress record, status | [planning.md](docs/agents/planning.md) | IDs collide, work lands on the wrong branch, the next session cannot pick it up |
| Running, adding or repairing checks; claiming something works | [validation.md](docs/agents/validation.md) | "checked" means something different each time; claims rest on no evidence |
| Creating, moving or superseding a document; two documents disagree | [document-governance.md](docs/agents/document-governance.md) | decisions end up in chat or the wrong folder; two docs give two answers |
| Continuing work or finding history | [current status](docs/progress/current-status.md), then [task index](docs/plans/task-index.md) | work restarts from guesses or old chat |
| Product, design or code work | `docs/intent/`, then `docs/product/` | an unconfirmed guess or a broken promise gets built |
| Adding or changing any product decision (P-), even one line | run the product-design skill, then [hard gates](docs/agents/document-governance.md) | the hard gates are skipped unnoticed |
| Choosing a language, framework, platform or service | `docs/architecture/` | an accepted decision is silently reversed |

Before saying anything is checked, run `python3 scripts/check.py`.
