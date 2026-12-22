# UD-04 · Commit pre-init docs and fix the prototype ignore rule

- Date: 2026-12-18
- Status: done
- Owner sign-off: "UD-04 完成" (2026-12-22)

## What was done

- Committed the four documents written before UD-01, which no task had committed: [intent](../intent/2026-12-17-intent-v1.md), [product v1](../product/2026-12-17-product-v1.md), the [probe conclusions](../architecture/prototype/2026-12-17-lms-access.md) and the design references in `docs/product/design-explorations/`. Owner's answers, 2026-12-18: probe doc "去掉私人部分后提交", design references "课程代码换掉后提交", product draft "批准写入".
- Private study data taken out (owner's choice): in the probe doc the owner's units became Unit A–G and grade, completion, quiz, submission and timetable counts were removed (27 edits; methods, fields and verdicts kept); in the design references the real unit codes became ABC1001–ABC1004; in the product doc 18 places that copied raw probe numbers or the owner's courses as test data now give the probe's verdict or describe sample data. The intent doc only cites probe IDs and verdicts and is unchanged.
- `.gitignore`: `prototype/` became `/prototype/`, so only the root experiment-code folder is ignored and `docs/architecture/prototype/` is committed, as [document-governance.md](../agents/document-governance.md) always intended. This reverses the "都忽略" answer recorded in UD-01.
- Rules that would have caught this:
  - [document-governance.md](../agents/document-governance.md): the experiment row names both folders; decision docs carry a probe's verdict and link, never its raw numbers or the owner's account data; a document waiting on a public-or-private answer is asked about in the task that finds it and listed under Waiting on you; the owner's study data is listed as may-be-private.
  - [planning.md](../agents/planning.md): a question only the owner can answer goes under Waiting on you, never only under Next steps.
  - repo-hygiene check (`scripts/check_repo_hygiene.py`, [validation.md](../agents/validation.md)): a file in `docs/` that is neither committed, staged nor git-ignored now fails the check.
- Outside this repo (the owner's user-level skills, not under git): init-project now asks about pre-existing files during init instead of only listing them, renders `/prototype/`, and its document-governance template carries the verdict-not-numbers rule; prototype step 7 says the numbers stay in the conclusion doc.

Added 2026-12-19, after the owner's review of the repo against the course notes (drafts approved: "批准写入"):

- Architecture decisions use D- IDs, because A- is taken by actions in the experience spec.
- The intent doc was renamed from `lms-hub` to `intent-v1` and its outdated lines corrected (diagram, RA-01, the note under Non-goals); no R- or N-item changed.
- The product doc was split: [visual style](../product/design-decisions/2026-12-17-visual-style.md) (P-11) and [experience spec](../product/exp-spec/2026-12-17-v1-screens.md) (S-, A-, F-, G-items) moved out unchanged.
- RA-02 was read: [terms and privacy check](../research/2026-12-19-terms-and-privacy.md).
- Market research was proposed; the owner said "先不用".
- 2026-12-22: dropping P-10's keep-alive was proposed because of Monash clause 2.6.13. The owner kept it ("留着保活", "我觉得我们没绕过"). P-10 and the terms and privacy check now record the owner's view, the other reading and how it is settled (ask Monash); sync sends only reads the screens need, never a session touch. Drafts approved: "可以".
- 2026-12-22: merged `main` (UD-05, doc frontmatter) into this branch; owner: "合并吧". The conflict in current status was resolved by hand. Owner on backfilling frontmatter into the baseline files: "不要，已经标记为完成文件不要动"; recorded in [document-governance.md](../agents/document-governance.md), Frontmatter, and in the check script's baseline comment. This branch's documents were already in the UD-05 baseline; if this record is renamed at completion, its baseline entry must follow.
- 2026-12-22: probe E7 listed every information type on Moodle and Ed and tested each in the owner's session, YouTube playback included ([probe](../architecture/prototype/2026-12-17-lms-access.md)).
- 2026-12-22: product doc: P-14 (seven things a student can do) and P-15 (one done mark, synced) added; P-01, P-06, P-12, PN-01, PN-02 changed; layout details left P-09 and P-13. Intent: R-02, R-05c, R-05d, R-09, N-05 changed. Experience spec follows. Owner's words: "确认并写入", answering a question that named the five items and the four drafts. AGENTS.md invariants, both READMEs and the terms and privacy check were brought in line.
- 2026-12-22: undo of done and read marks follows the original site (P-06, P-15), after both code bases were read for what can be undone. Owner: "不要，就保持一致就行"; and "可以" to not taking over "read" from Moodle for an announcement that is only old.

## Problems met

- Problem: E3 recorded that Moodle units hold no videos. Status: solved. How it was solved: it had read only course front pages; E7 read section pages and corrects it.
- Problem: the owner was told Moodle has no way to mark a post unread. Status: solved. How it was solved: the source has it, behind a site setting that Monash's site showed as off in every unit checked; P-06 and the probe now say so.
- Problem: Ed answered 429 (too many requests) after about 250 lesson reads. Status: solved for the probe. How it was solved: stopped, then small spaced requests; recorded as a limit for the architecture.
- Problem: the summary given to the owner mixed product and visual design, because P-09 and P-13 still held layout. Status: solved. How it was solved: layout moved to the experience spec.

- Problem: monash.edu and oaic.gov.au refuse automated reading. Status: solved in part. How it was solved: Monash's policy text came from its public policy server (publicpolicydms.monash.edu) and the Privacy Act from legislation.gov.au; the regulator's guidance pages stay unread, as the document says.
- Problem: why the docs were never committed. Status: solved. How it was solved: traced to five steps. (1) The docs were written before the repo existed, but the course notes (Year 2, Lesson 1) say to run init as soon as the idea is confirmed; init committed only the files it rendered and listed the rest. (2) The rendered `.gitignore` rule `prototype/` had no leading slash and also hid `docs/architecture/prototype/`. (3) The product doc copied raw probe numbers from the owner's accounts, so it looked private and was held back, against the course's "only the conclusion goes back to the decision" (Year 2, Lesson 2). (4) The open decision was filed under Next steps while Waiting on you said "Nothing open", so it was never put to the owner. (5) Every later task ran in a worktree, which lacks untracked files, and UD-02 narrowed the hygiene check to tracked files, so nothing showed the gap.
- Problem: removing the worktree copies of the docs while drafts were reviewed was refused by the permission classifier. Status: solved. How it was solved: the copies stayed untracked and unstaged until the owner answered; nothing was committed before then.
- Problem: a Python edit script wrote the product draft with CRLF line endings on Windows. Status: solved. How it was solved: converted back to LF; later scripts write bytes.
- Problem: the scan before the push found a line in this record that could hint at the owner's courses, in the branch's first commit. Status: solved. How it was solved: the line was reworded and, by the owner's choice ("去掉再推送"), the branch went into `main` as one squashed commit, so public history never holds it.

## Evidence / checks

- `python3 scripts/check.py` before the commit: passed (see the commit).
- The new hygiene rule was seen failing on the five uncommitted files in this worktree before they were staged.
- A scan for real unit codes and completion counts in the four committed docs found only false positives (video playback times, the word "maximum").
- Not checked: the init-project skill was edited but not re-rendered into a test folder.
- 2026-12-19: every relative link in `docs/` was checked with the new files in place; the moved sections were compared line by line with the old product doc.
- 2026-12-22: E7 sent only reads. Moodle completion state was the same before and after; opening activity pages will have left view records. Reading-list links were launched, which records a visit.
- Not checked: sending done or read marks on either site.

## Still open

- Test sending a done mark and a read mark on Moodle and Ed (P-15, P-06). It changes the owner's account, and on Ed it may not be reversible, so it needs the owner's yes.
- Leganto reading lists: every link tried was unavailable; test one that opens for the owner.
- The init-project skill's templates still give architecture decisions A- IDs, so a new repo would meet the same clash.

## Next step

The architecture doc (system-architecture).
