# Validation

Which checks exist, how to run them, what each one proves, and how evidence is chosen and reported. AGENTS.md links here for selecting, running, adding or repairing checks and for accepting a claim that something works.

## The one entry

`python3 scripts/check.py` runs every check below, in order, and stops at the first failure. "Checked" means this command passed.

- It holds only checks that pass today: a check that is red from day one teaches everyone to ignore red.
- A check that cannot pass yet goes under Not yet, with why and when it will be added.
- It runs on this computer. CI only when the owner asks for it, and CI then runs this same command.
- The checks of the extension need its packages: run `npm ci` once in a new checkout or worktree.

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
- Proves: no finished document in `docs/intent/`, `docs/product/`, `docs/architecture/`, `docs/research/` or `docs/progress/` was edited, deleted, moved or set back since it was finished, compared with `main` and with this branch's own commits; marking it superseded is allowed, and in `docs/product/` and `docs/architecture/` adding lines that hold a new decision ID ([document-governance.md](document-governance.md), Finished documents).
- Does not prove: that the new decision names what it replaces, or that the replaced one is marked.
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

### form

- Command: `npm run form` (exit 0 = pass); `npm run fix` repairs what it can
- Proves: the files in `src/` and the settings files follow one form and have none of the common mistakes Biome knows.

### layers

- Command: `python3 scripts/check_layers.py` (exit 0 = pass)
- Proves: each folder of `src/` uses only the folders that D-17 of the [architecture](../architecture/2026-12-25-architecture-v1.md) allows it, `core` and `university` use no package, only the entry files in `src/entrypoints/` use WXT (D-03), and only the gate, `src/connectors/gate.ts`, makes requests (invariant 5), and only `src/pages/Viewer.tsx` and `src/pages/Player.tsx` show frames. The browser alone would let a page ask Moodle too, because pages and the background program share one content policy. A new folder needs a row in the script's table, which follows D-17.

### types

- Command: `npm run types` (exit 0 = pass)
- Proves: the types fit together; a text that is missing in English or 简体中文 fails here (`src/pages/texts.ts`).

### tests

- Command: `npm run test` (exit 0 = pass)
- Proves: what the `*.test.ts` files beside the code say, in Node.js with a stand-in for the browser's database. `Temporal`, which the browsers have built in, is switched on in Node.js by `vitest.config.ts`. Nothing here runs in a browser. Answers of Moodle are made up, in `src/connectors/moodle.fixture.ts`, so a pass does not show that the real Moodle still answers in that shape.

### screens

- Command: `npm run screens` (exit 0 = pass; two to four minutes, longer on a busy computer; needs Microsoft Edge on this computer, and downloads no browser). Parts of it may run side by side with `-t`, each with its own `SCREENS_PART` in the environment and `--maxConcurrency=3`; no more than two on a computer with 16 GB. Two parts of about the same length: `-t '^every state (?!.*by night, in zh-CN)'` and `-t '^(?!every state )|^every state .*by night, in zh-CN'`
- Proves: Today, Deadlines, Announcements, the page of a unit, Manage units, Search, Student support and Settings in the installed Edge, on the made-up data in `tests/screens/made-up.ts`, in every state this version can be in, by day and by night, in both languages:
  - axe finds no fault, and no text on glass is fainter than AA against the least favourable point behind it;
  - every control is reached by keyboard and shows a ring, a card gives the focus back, and nothing is wider than the window from 1440 down to 320 px;
  - what each state says and what it must not say; the page keeps to the extension's own content rules and reaches no address outside;
  - Today shows of the next 7 days what Deadlines shows, and no state of it says a word on marking read, which Unidock cannot do yet;
  - "New grades" on Today shows only what was graded in the last 24 hours, with the mark, and names the units whose grades were not read;
  - the grades of a unit show each part with its mark, highest mark and feedback, and no grades, no grade page and a page that was not read are three different sentences;
  - percentages are typed and saved by keyboard, count only after "Save", and the page says when the total is missing or not complete;
  - no player is loaded before the student's press, by an address alone or while Unidock signs in; the way to the original and "Skip this video" stand with each video; the made-up player shows nothing of the real ones;
  - a video in a text stands at its place, one that plays goes on when the network goes and comes, and an address that only looks like one of the three sites never becomes a player;
  - before "Play" each video shows its site's own picture, asked for without the page's address and only once its place comes near; where none comes, a cover stands there with the unit and the date or site; "Play" can be read on a white, a black and a busy picture;
  - a press in a list of videos opens the page of that video and plays it there once; a later visit, and a press offline, play nothing;
  - results of the search open while typing, and the keyboard stays in the box; each leads to its place and back to its line; what was typed stands in no address; another account finds nothing;
  - the 38 links of Student support stand there in every state, open in a new tab, and nothing is asked of their pages;
  - the page of a unit says what was not read, what is not open and what is gone, and leads to Moodle or Ed for what Unidock does not show.
- The page is shown by a test page (`tests/screens/main.tsx`), not by the loaded extension, because the state, the clock and the language cannot be set there. So loading, the icon, updating and real syncs are still tried by hand, and likeness to the mock is judged by the owner.

### build

- Command: `npm run build` (exit 0 = pass)
- Proves: the extension can be built. The result is in `output/chrome-mv3`, for Chrome and Edge alike.
- It replaces that folder. An extension loaded from it takes the new files at the next reload or browser start.

### permissions

- Command: `python3 scripts/check_permissions.py`, after a build (exit 0 = pass)
- Proves, from the manifest that was built: the permissions and sites equal `permissions.json`, where each has its reason; the extension's ID is unchanged (D-02); no web page may talk to Unidock; scripts come only from the package, pictures from there and the addresses under `pictures`, and frames from those under `frames`. The sites under `headers` have one header rule each, which holds only for frames on Unidock's own pages, and nothing else is asked of them.
- A new permission is added to `permissions.json` in the task that needs it.

## Not yet

- The loaded extension in a browser (D-18 names it): loading, the icon, the alarm and an update are tried by hand, with a test program that is not in the repository. Added when a public release is prepared.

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
