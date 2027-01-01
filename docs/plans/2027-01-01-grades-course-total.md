# Development plan 7: grades and the course total

- State: approved by the owner 2027-01-01 ("Approve as recommended", UD-21), with both questions below answered as recommended. .1 to .3 are built and signed off the same day ("Done, go on").
- Goal: each unit has a Grades part with every mark and the course total so far, and Today points out new grades.
- Builds on: [product v4](../product/2026-12-25-product-v4.md) (P-02, P-05, P-13, P-17, P-18, P-20, P-21, P-23, P-26, P-34, P-35; H-02 to H-06, H-08), [experience spec v4](../product/exp-spec/2026-12-25-v4-screens.md) (S-03, S-06, A-20), [architecture v1](../architecture/2026-12-25-architecture-v1.md) (D-05 to D-08, D-11 to D-13, D-17, D-20), probes [E5](../architecture/prototype/2026-12-17-lms-access.md) and [E10](../architecture/prototype/2026-12-25-extension-background.md), the [mock of all screens](../product/design-explorations/2026-12-30-all-screens-mock.html).
- Follows [plan 6](2026-12-31-ed-dates-quizzes-match.md) and takes over the first row of its "Later plans". It overturns nothing that was built.
- Branch `claude/ud-21-grades-course-total`, from commit `6375963`, in its own worktree. UD-21 covers this plan and its building.

## For the owner to decide

**The look is done** (owner, 2027-01-01: "Yes, look first"). What was seen is under "Found on the way". It changed this draft: no unit shows percentages in a column, so .4 is left out; in most units the teacher writes them into the names instead, which is the new question 2.

**Decisions that were missing.** The owner answered both as recommended on 2027-01-01. They became P-34 and P-35 in product v4 the same day ("Approve P-34 and P-35").

| | Question | Answer | Where it goes | Needed for |
|---|---|---|---|---|
| 1 | What is one "part" of a unit, which has one percentage? P-23 says "items of one kind, such as quizzes", while the mock has two lab reports standing alone, and both "Lab notebooks" and "Problem sets" as groups. Only a few units have groups made by the teacher | In this order: **an item with a percentage in its name is a part of its own; then the teacher's group it stands in directly; then each assignment is a part of its own, and the rest forms "Quizzes", "Attendance" and "Other activities"**. A group of one item is shown as that item. You give each part one percentage, so a wrong cut means doing it again | a new product decision, P-34, which replaces a part of P-23 rule 1 | .1, .2 |
| 2 | May Unidock take the percentage out of a name, such as "Essay (20%)"? P-23 and D-12 know only Moodle's column and what you type | **Yes, but only as a suggestion**: "Add percentages" opens with those numbers filled in, you check them and press "Save". Nothing counts before that, and you can change them. A name can be out of date or mean something else, such as "80% to pass" | a new product decision, P-35, which adds to P-23 rule 3 | .2 |

P-33 was shown to the owner in plan 6 and dropped, so its number is not used again.

**The approval also decides**

3. **A unit without a grade page says so**: "Moodle has no grade page for you in this unit." These words are new. About half of the units are like this, and "Grades can't be shown right now" would sound like a fault that passes.
4. **.4 is left out.** .1 to .3 are complete without it: the total comes from the percentages you save. It is built when a unit shows Moodle's column ("Later plans"). D-12 foresaw this.
5. **Kept on the device**: each item's name, mark, highest mark and feedback, and the percentages you add (P-05, P-23). Until now only "has a mark" was kept; P-26 rule 4 left this to P-23. Not kept and not shown: rank, class average, the name of whoever graded, and Moodle's own totals, which can differ from Unidock's (P-23, Cost).
6. **A mark without points does not count in the total.** A mark in letters, or one without a highest mark, is shown as Moodle writes it. One new sentence under the total says how many are left out, because a total that hides this would be wrong. A mark of 0 does count.
7. **Empty fields are saved as 0%**, as the mock does, and the page then says what the percentages add up to. More than 100% cannot be saved. Where an exam is not on Moodle's page, they stay below 100%, and the page says that the total is not complete.
8. **A part that is new has no percentage**, so the total goes away and the page asks for it. The others stay as you typed them.
9. **"No grades released yet"** stands only where Moodle's page lists no item at all. Otherwise every item is listed, with "Not marked". Items the teacher hides cannot be seen, here or on Moodle.
10. **Marks of Ed stay in the lessons.** The Grades part is made from Moodle's grade page only. A unit that is only on Ed has no Grades part.
11. **Feedback is the text on the grade page.** A marked file or a rubric is on the assignment's own page, one press away on Moodle.

## The tasks

| | Task | Priority | What can be seen when it is done | Waits for | Status |
|---|---|---|---|---|---|
| .1 | Every mark of a unit | P0 | "Grades" on the page of a unit: all items, marks, groups and feedback | P-34, stored | built |
| .2 | Percentages, and the total so far | P0 | check or add the percentages once, and see "Course total so far" | .1; P-35, stored | built |
| .3 | New grades on Today | P1 | an assignment graded in the last day stands on Today with its mark | .1 | built |
| .4 | Percentages from Moodle's column | P2 | they stand there locked, and replace yours once, with a notice | a unit that shows the column | left out |

**Why this order**: the others need the marks of .1. **.1 is also the riskiest**: it reads far more of a page that Unidock uses only for "above 0", and a wrong group or highest mark makes every total wrong. The look lowered that risk. .2 comes before .3 because it answers "How am I doing?" and asks Moodle for nothing new.

**Where it can be cut**: after .2. .3 completes the goal.

## How it runs

- One ID, one branch, one worktree, one session. Tasks in order, one commit each, message `UD-21.1: …`. The same commit updates Status here and says what was checked and what was not.
- Before .1: take `main` into the branch, run `npm ci`, compare the file lists below with the code.
- A task changes only the files it names; anything else goes under "Found on the way".
- `python3 scripts/check.py` is green after every task. The same error after three fixes: stop and tell the owner.
- The extension is loaded from the worktree's `output/chrome-mv3` only, because its ID is fixed.
- After the last task: take `main` in again, run the checks, go through every "Done when" with evidence, report Checked and Not checked, and stop. No merge and no push.

**Rules for all**

- Nothing is sent to Moodle or Ed. No page that Moodle ticks when viewed is opened by itself (D-12).
- A grade page that was not read is never shown as "no grades", and it changes nothing saved (P-21). Done deadlines stay as they are now (P-26).
- All requests go through `src/connectors/gate.ts`. Outside HTML, feedback included, is shown only by `src/pages/Cleaned.tsx`. No new package, permission or site.
- No mark, name or percentage in a log or an error message.
- Made-up data in all tests, written before the code. Each look at the owner's account needs their yes at that moment.
- All text in English and 简体中文, everything by keyboard. A test counts only if it fails when the code is broken on purpose.

## .1 · Every mark of a unit

1. **Status**: built, 2027-01-01. Checked by the tests named in point 6 and by breaking the code on purpose in 15 places, each noticed by a test. Not checked: three units beside Moodle, which is the owner's look.
2. **Waits for**: nothing; P-34 is stored.
3. **Files**: new `src/core/grades.ts`, `src/store/grades.ts`, `src/pages/Grades.tsx`. Changed: `src/connectors/` (`moodle-grades`, `moodle`, `moodle.fixture`), `src/core/` (`jobs`, `deadlines`), `src/store/` (`database`, `moodle`, `material`), `src/pages/` (`Unit`, texts, styles), their tests, `src/sync/run.test.ts`, `tests/screens/`, `docs/agents/validation.md`.
4. **Change** (P-05, P-21, P-23 rule 1, P-34, S-06, D-05, D-07, D-20):
   - The grade page that each sync reads already gives all its items, so there is no extra request. Columns are found by their headings, and the group of an item by the sign that Moodle puts on its cells, because the total row of a group can be missing.
   - "Grades" is the fourth button on the page of a unit. Each part shows its mark and highest mark, or "Not marked", with its feedback. A group shows its sum, "{n} of {m} marked", and starts folded when it has more than three.
   - Until .2 there is no word on percentages or a total.
   - "No grades released yet", and "Grades can't be shown right now" with "Open grades in Moodle". Marks read before stay, with their time.
   - A unit without a grade page is told apart from a page that could not be read. Moodle answers 404 there, which today counts as "changed". .3 needs the difference too.
   - The test that no mark is saved (UD-17) is turned round: the mark is saved only with the grades, never with the deadlines.
5. **Done when**: the owner opens a unit and finds every item of Moodle's grade page with the same mark and feedback, in the teacher's groups; Deadlines stands as before.
6. **Checked by**: tests: groups, groups in groups, none, one without a total row, an empty one; rows without cells; no grade page (404); each kind of mark in today's tests, and 0; no highest mark; feedback with HTML; an item without a link; total rows left out; other columns present or missing; a page that is empty, refused, changed, in another language, of another account; a mark taken back; a completed unit; a store of the version before. All tests of P-26 stay green. Screen tests by day and night, both languages, 1440 to 320 px, by keyboard, with axe. By hand: three units beside Moodle: one with groups, one without, one without a grade page.
7. **At the same time as another**: no, all later tasks change the same files.

## .2 · Percentages, and the total so far

1. **Status**: built, 2027-01-01. Checked by the tests named in point 6 and by breaking the code on purpose in 17 places; 13 were noticed at once, three after a test was added, and one showed a line that did nothing, which was taken out. Also changed, beyond point 3: `src/pages/Unit.tsx`, two lines that hand the percentages to "Grades". Not checked: two units worked out on paper, which is the owner's.
2. **Waits for**: .1; P-35 is stored.
3. **Files**: `src/core/` (`grades`, `commands`), `src/store/` (`database`, `grades`, `material`), `src/entrypoints/background.ts`, `src/pages/` (`Grades`, texts, styles), their tests, `tests/screens/`.
4. **Change** (P-17, P-23 rules 2, 3 and 5, P-35, A-20, D-12):
   - "Add percentages" opens one field per part and says what they add up to while typing. "Save", "Cancel", and later "Change percentages".
   - Where the name of an item carries exactly one percentage, its field is filled in, with a line that says where the number is from. It counts only after "Save".
   - With them: "Course total so far", "{n}% of the unit is marked", and for each part what it is worth and the points it brings. Inside a group each item counts by its highest mark.
   - "The percentages add up to {n}%, so the total is not complete."
   - The percentages are kept in Unidock only. No sync changes them, and another account does not see them.
5. **Done when**: in a unit with percentages in the names, the owner finds them filled in, saves them, and sees the total they work out by hand; in another they type them; after "Sync now" and a restart both are the same.
6. **Checked by**: tests: a quiz worth 10%, scored 6 of 10, gives 6 of 100 and "10% of the unit is marked"; a group marked in part; nothing marked; 0; letters; percentages of 15, 25 and 0; over 100, negative, decimals; a part that is new, gone or renamed; names with "(20%)", "(2.5%)", "- 5%)", two percentages, none; filled in and not saved, which must not count; a name that changes after "Save", which changes nothing; two accounts; no request for the press. Screen tests of these states and of the form by keyboard. By hand: two units worked out on paper.
7. **At the same time as another**: no.

## .3 · New grades on Today

1. **Status**: built, 2027-01-01. Checked by the tests named in point 6 and by breaking the code on purpose in 14 places, each noticed by a test. Also changed, beyond point 3: `src/pages/Grades.tsx`, which gives Today the way a mark is written. `src/core/jobs.ts` and `src/pages/App.tsx` needed no change. A page that could not be read is tried again for a day and then left, because its mark is no longer new. Not checked: how long the first sync takes with the pages of all graded assignments, and the next real grade, which are the owner's look.
2. **Waits for**: .1.
3. **Files**: new `src/connectors/moodle-assignment.ts`. Changed: `src/connectors/` (`gate`, `moodle`, `moodle.fixture`), `src/core/` (`grades`, `material`, `jobs`), `src/store/` (`database`, `grades`, `material`), `src/sync/run.ts`, `src/pages/` (`App`, `Today`, texts, styles), their tests, `tests/screens/`, `docs/agents/validation.md`.
4. **Change** (P-13 rule 1, P-18, S-03, D-08, D-12):
   - When an assignment has a mark that is new or changed, the sync opens its own page once and keeps one thing of it: the time beside "Graded on". Without that time it is not asked again until the mark changes.
   - It is not opened when Moodle ticks it by viewing, or when that is not known.
   - "New grades" stands on Today between announcements and materials: this semester's assignments graded in the last 24 hours, with the mark. A press shows the feedback, "All grades" and the way to Moodle.
   - A quiz, or a grade without that time, stands in its unit only.
   - A unit whose grades could not be read is named in the panel; one without a grade page is not.
5. **Done when**: an assignment graded two hours ago stands on Today with its mark and is gone a day after it was graded; the same mark stands in its unit all the time.
6. **Checked by**: tests: graded 2 hours, 23 hours and 25 hours ago; no time, a time that cannot be read, Moodle's zone unknown; a changed mark; a quiz; ticked by viewing, never opened; the name of the grader, not saved; a completed unit; page refused, signed out, "too many requests" and the sync after it; no second request while nothing changes. Screen tests of the panel, full, empty, and not read. By hand: the next real grade, which may take weeks.
7. **At the same time as another**: no.

## .4 · Percentages from Moodle's column

Left out on 2027-01-01, before the plan was approved: no grade page has the column. The number is not used again. What the task will need is kept here.

**The trap.** P-23 rule 3 says that a percentage Moodle publishes always wins. Moodle's column is called "Calculated weight". In Moodle's public code (version 4.5, read 2027-01-01) it says how much an item counts in the total *as it stands today*, not what it is worth in the unit. With the usual setting, an item without a mark has 0 and "( Empty )", and the marked ones are stretched to 100%. After one quiz worth 10%, the column can say 100% for that quiz. Taking that, and locking it, would show a wrong total. So before this is built, the owner decides when the column counts. Recommended then: only when every part has a number, none says "( Empty )", and together they make 100%.

## Not in this plan

| Left out | Why | Comes |
|---|---|---|
| "Best 8 of 10", hurdles and bonus marks in the total | P-23 accepts that the total differs there | when the owner finds a total wrong |
| Percentages from Moodle's column (.4) | no unit shows it | when one does |
| Rubrics, marked files, attendance | each on a page of its own that Unidock does not read | not planned yet |
| What mark is still needed for a goal | no decision asks for it | not planned |

**Later plans.** None may run beside this one, since all change the same pages. Only the test of the marks may, because it writes no code in `src/`; it needs the owner's yes each time.

| Result | Waits for |
|---|---|
| Percentages from Moodle's column | a unit that shows it; the owner's word on when it counts |
| Done and read marks go to Moodle and Ed | the test of the marks |
| Videos, search, Student support | this plan |
| Ready for others | the plans above |

## What could go wrong

| Risk | Seen in | Then |
|---|---|---|
| A unit without groups has dozens of single parts | .2 | P-34 puts all but assignments together; if too many fields are left, the owner decides again |
| A percentage in a name is not what the item is worth | .2 | it is only filled in, and the sum beside it shows when something is off |
| The first sync opens one page for every graded assignment | .3 | they come last and go on in the next sync (D-08); the time is measured and reported |
| A unit shows Moodle's column one day | later | the percentages you saved go on counting, until that task is built |

## Found on the way

- **The look at the grade pages (2027-01-01, the owner's own session in ego-browser, reading only, kinds and masked forms).** All units were looked at, completed ones included, and the page of one graded assignment. How many units and marks there are is left out, because that is the owner's own data.
  - Every grade page has the same four columns as in E5: Grade item, Grade, Range, Feedback. "Calculated weight" and "Contribution to course total" are nowhere.
  - In about half of the units Moodle answers "not found" (404) instead of a grade page. Two of these answers were looked at: each is a normal Moodle page of the same account.
  - Most units with a grade page have no groups. Where there are some, they can lie inside each other, be empty, or have no total row. The cells of every item name its group.
  - **In most units with graded items, names carry percentages**, always on items and never on groups, in forms like "(20%)", "(2.5%)" or "- 5%)". In some units they make exactly 100%. In the others some items have one and some do not, and the sum stays below.
  - Nearly every item has a highest mark in numbers. The exceptions are marks in words such as "competent", and items without any range. A few marks are words although the range is in numbers.
  - Feedback stands on some items, with paragraphs, lists, headings and bold text, nothing that `Cleaned.tsx` does not show.
  - Many pages have rows without any cell. By Moodle's public code these are items hidden from the student.
  - "Graded on" stands in the feedback table of the assignment, and its date has the form that `readPageDate` in `src/connectors/moodle-lists.ts` reads already. The assignment that was opened is one that viewing cannot tick.
- "( Dropped )", "( Extra credit )" and "( Excluded )" stand only in Moodle's weight column, so "best 8 of 10" and bonus marks cannot be recognised in these units. P-23 accepts that the total can differ there.
