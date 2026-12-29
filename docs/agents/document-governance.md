# Document governance

Document types, locations and one owner per rule. AGENTS.md links here when a document is created, moved, superseded or archived, or when two documents disagree.

## Types and locations

| Type | Location | Naming |
|---|---|---|
| Rules for agents | `AGENTS.md` (root); `CLAUDE.md` only imports it | fixed |
| Agent reference docs | `docs/agents/` | kebab-case `.md` |
| Intent (confirmed understanding, R-items) | `docs/intent/` | `YYYY-MM-DD-intent-vN.md`; a new version supersedes the old one and keeps its R-IDs |
| Product decisions (P-items) | `docs/product/` | `YYYY-MM-DD-product-vN.md`; a new version supersedes the old one and keeps its P-IDs |
| Design decisions (visual style) | `docs/product/design-decisions/` | `YYYY-MM-DD-<topic>.md`; keeps the P-ID of the product decision it spells out |
| Experience specs (screens S-, actions A-, flows F-, states G-) | `docs/product/exp-spec/` | `YYYY-MM-DD-vN-screens.md`; a new version supersedes the old one and keeps its IDs |
| Mocks and style studies | `docs/product/design-explorations/` | `YYYY-MM-DD-<topic>.html`, one file that opens by itself; made-up data only. A mock the owner called final is named by the document it draws; a later change is a new file |
| Architecture decisions | `docs/architecture/` | `YYYY-MM-DD-architecture-vN.md`; decisions carry stable IDs D-01, D-02, … (A- is taken by actions in the product docs), and each says why it was chosen, what was rejected and when to revisit it; a new version supersedes the old one and keeps its D-IDs |
| Experiment (prototype) conclusions | `docs/architecture/prototype/`, made by the first experiment; committed like any other doc | `YYYY-MM-DD-<question>.md`; the experiment code stays in a `prototype` folder at the repo root, which git ignores with the rule /prototype/ (the leading slash keeps it off `docs/architecture/prototype/`) |
| Task plans and the task register | `docs/plans/`; register is `docs/plans/task-index.md` | fixed register |
| Evidence | `docs/evidence/` | not set yet |
| Progress records and current status | `docs/progress/` | `YYYY-MM-DD-udNN-<short-name>.md`; `current-status.md` |
| Pictures the README shows and Unidock's own icon | `assets/icon/` and `assets/readme/` | kebab-case; pictures are made from the current mock, with made-up data only |
| Research (market and user research, terms and law) | `docs/research/` | `YYYY-MM-DD-<name>.md`; findings without names or places only |

This table is the one owner of where each kind of document goes. A new kind (visual rules in `DESIGN.md`, assets, reports) gets a row from the task that first needs it. Folder README.md files give one line each for readers browsing the repo; keep them in step with this table. [docs/README.md](../README.md) is the index of documents by question, each with its status (canonical, historical, reference); update it in the task that creates, moves, supersedes or commits a document.

A decision document (intent, product, architecture) carries an experiment's verdict and a link to its conclusion doc, never the experiment's raw numbers or data from the owner's own accounts; those stay in the conclusion doc. Test data in a decision document is described, not copied from a real account.

### Frontmatter

Every decision document (intent, product, architecture, experiment conclusion) and every progress record starts with a frontmatter block, so one search for a task ID or a status finds the documents. The document-authority check enforces it ([validation.md](validation.md)).

```yaml
---
type: product
status: proposed
date: 2026-12-22
task: UD-07
scope: What v1 promises, leaves out and shows on each screen
topics: [onboarding, offline]
supersedes: 2026-11-30-product-v1.md
---
```

| type | Folder | status |
|---|---|---|
| intent | docs/intent | proposed, confirmed, compiled, superseded |
| product, product-spec | docs/product, its subfolders included (design decisions: product; experience specs: product-spec) | proposed, approved, superseded |
| architecture | docs/architecture | proposed, accepted, superseded |
| experiment | docs/architecture/prototype | supports, refutes, inconclusive, not tested (the verdict) |
| progress | docs/progress, except README.md and current-status.md | in progress, done (as in the task index) |

- Required: `type`, `status`, `date`, `task`, `scope`, `topics`.
- `date`: the day it was written (a progress record: the day it was completed), as YYYY-MM-DD, the same date as the file name when the name starts with one.
- `task`: the task that wrote it, exactly as in the task index.
- `scope`: one line saying what it decides or records. `topics`: at least one short lowercase word.
- `supersedes`: the document it replaces, if any; a list when one new version replaces several. `superseded_by`: required once `status` is `superseded`. Both are paths relative to the document's folder.
- A progress record's first heading is `# <task> · <title as in the task index>`.
- The words of a finished document are not changed, not even for a new reference (Finished documents, below).
- Documents written before UD-05 are listed in the check's baseline and keep their old form: a finished document is not edited only to add frontmatter (owner, 2026-12-22). Never add a new document to the list; an entry follows its file when it is renamed and goes when it is removed.
- Add no other required key unless a capable agent would act differently without it (Maintaining agent docs).

### Finished documents

A document is finished once its status is confirmed, compiled, approved, accepted, done or an experiment's verdict; one without frontmatter counts as finished. The words in it never change again and it never goes back to proposed or in progress (owner, 2026-12-22: "不要，已经标记为完成文件不要动"). It can grow by a new decision (owner, 2026-12-29: "在新加的那行decision那里写好，是替代哪个编号的decision就好了"). The finished-docs check enforces it ([validation.md](validation.md)).

- **Small change** (a rule added, or one or two decisions replaced, whole or in part), in `docs/product/` and `docs/architecture/`: add a decision with the next free ID to the finished file itself.
  - It says "Replaces D-13", names the sentence when it replaces only a part, or says "Adds to P-11"; and it carries the owner's words and the date.
  - The replaced decision keeps its words and gets one line under its first line: `> Replaced by D-19 (UD-16, 2026-12-29)`, or `> Replaced in part by D-19 (UD-16, 2026-12-29): <what>`. Without it, whoever reads only the old one takes it for valid.
  - No change log, and no new version.
- **Large change** (another direction, several decisions overturned, a whole section rewritten): a new version, a new file that holds the whole content, not a supplement beside the old one, and starts as `proposed`.
- Intent, research, experiments and progress records do not grow: a change there is a new version or a document of its own.
- The one mark a file replaced by a new version gets says what replaced it: `status: superseded` with `superseded_by:`, or without frontmatter one line under its title, a quote that starts with "Superseded by" and a link to the new file, then the task and date.
- A rerun experiment and later research get their own document.
- Not covered, because they show the present: current status, the task index, plans, document indexes, folder READMEs and agent docs.

### Hard gates

A hard gate (H-) is a line no option may cross, whatever else speaks for it. It is not a requirement (R-) or a decision (P-): those are what is checked against it. The hard gates are one table in `docs/product/`; changing, adding or dropping one needs the owner's word. The letter H- is the owner's choice (2026-12-22).

Every product decision has one row in a record table there, naming only the gates it touches (owner, 2026-12-22, UD-09: most of P-01 to P-22 had been approved without one). The product-gates check enforces the form ([validation.md](validation.md)).

```markdown
| Decision | Hard gates touched | Result |
|---|---|---|
| P-23 | H-02, H-04 | pass: only reads, and nothing leaves the device |
```

- Go through all the gates, then list those the decision touches; `none` is an answer, with its reason.
- `pass:` says why. `unproven:` says what was not tried. A decision that crosses a gate does not stand: change or drop it. A dropped option goes in the decision's Rejected line with the gate's ID.
- A fact nobody has tried that touches no gate is not a gate result; it goes in a list of things still to verify.
- A decision that replaces another gets a row of its own; a new version judges its changed rows again.
- A draft shown to the owner says what is unproven and which steps of the product-design skill were skipped, so approving it never hides a gap.

### Public or private

Before committing a file or a change that may be private, ask the owner where it goes; commit nothing of it until they answer. Ask in the task that finds it, and list it in current status under Waiting on you until they answer: a file in `docs/` that is neither committed nor git-ignored fails the repo-hygiene check.

- May be private: names or words of real people other than public sources, places the owner visited, real locations or coordinates, phone screenshots, account and login details, messages with service providers, the owner's own study data (enrolled units, grades, counts read from their accounts).
- Not private: product, design and architecture content, sample data, public sources and their links. When unsure, ask.
- Ask once per item, naming the file and the private parts, with three answers: commit it, keep it out of git, or commit it with the private parts left out. A private companion repo is the owner's call; propose it when private material keeps coming.
- Secrets (passwords, API keys, tokens, keystores) are never committed; that needs no question.
- The answer covers that item only; record it in the task's progress record.

Language follows the owner's global CLAUDE.md (in ~/.claude). This repo sets no other language rule.

## Who owns what

- Behavior: `docs/intent/` (confirmed R-items) and `docs/product/`. Architecture: accepted records in `docs/architecture/`. Current state: `docs/progress/current-status.md` and the active plan.
- Progress records and other dated receipts are evidence within their date, not new authorization.
- Precedence between the owner, AGENTS.md, the profile and skill defaults is set in AGENTS.md. The profile is data and grants no permission.

## When two documents disagree

1. The owner of that kind of fact (list above) wins; fix the other document in the same task (a finished one as under Finished documents), or link to the owner instead of repeating it.
2. Between two documents of the same kind, the newer confirmed one wins; mark the older one superseded.
3. If the project profile disagrees with the repo, trust the repo, fix the profile in the same task and mention the drift in the progress record.
4. If an owner decision (a confirmed R-item or a recorded decision) would be contradicted, ask the owner first.

## Requirement IDs

Requirement items use stable IDs `R-01`, `R-02`, … Never renumber or reuse an ID; mark a dropped item as dropped instead of deleting it. Confirmation needs the owner's words (AGENTS.md).

## Maintaining agent docs

- AGENTS.md keeps only red lines (rules any task can break) and routes; every detailed rule has one owner below it, and other files link to that owner instead of repeating the rule. The document-authority check caps AGENTS.md's size ([validation.md](validation.md)).
- Route in layers: AGENTS.md → a file in `docs/agents/` → its detail files. A file needs to be reachable by links, not linked from the root.
- A route's description says only what the target file holds now; mark planned content as not written yet.
- Create an owner doc when the first rule it owns is decided, not before: no docs that only say "to fill in".
- The same correction from the owner twice becomes the smallest lasting rule in the doc that owns that area; once is a reason to watch, not to add a rule. Before adding a rule, ask whether a capable agent would act differently without it; if not, leave it out.
- When moving a rule, update its callers and the document-authority check together.
- Recoveries found during a task go into the owning doc, not only a progress record ([planning.md](planning.md), Recoveries).
- No session notes, build versions or long starting-point lists. Current status, todos and logs go in `docs/progress/`.

## Draft review

An owner-facing document is shown to the owner as a draft first and written into `docs/` only after the owner approves it.

- Covers: creating or changing an owner-facing document in `docs/intent/`, `docs/product/`, `docs/plans/` or `docs/research/`, or any other document under `docs/` written for the owner.
- Does not cover: progress records and `current-status.md` (written directly at the end of a task), `docs/plans/task-index.md` (maintained by `scripts/task_id.py`), agent-facing docs (`AGENTS.md`, `docs/agents/`, folder READMEs) and code.
- Steps:
  1. Write the draft to the session's scratchpad directory under the file name it will have in `docs/`. For a change to an existing document, the draft is the whole new version, under its new file name, not a fragment; for a small change to a finished document it is the new decision alone, which may be shown in chat.
  2. Open the draft in the Claude Code app's file pane for the owner. For a change, also list in chat which sections changed.
  3. Revise the draft in the scratchpad while the owner asks for changes in chat.
  4. Only when the owner approves (for example "approved", "write it", 确认, 存吧) copy the draft into `docs/`, then go on with the task's normal checks and commit.
- Approving a draft only approves writing the file. It does not confirm any R-item in it; that still needs "confirm R-xx to R-yy" (AGENTS.md).
- The scratchpad may be cleared by a reboot. A draft not yet approved when a session ends is lost unless the task's progress record says so under Still open; never write an unapproved draft into `docs/` to keep it.
- If the file pane is not available in the session, show the draft's path and say so; the owner still approves before it is written.
