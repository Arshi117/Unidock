# Development plan 6: Ed's dates, quizzes and code, and fixing a match

- State: approved by the owner 2026-12-31 ("按建议批准计划 6", UD-20), with both questions below answered as recommended. Changed the same day when the owner saw the decisions: "同意 P-32，取消 P-33 和 .4". .4 is dropped, and .1 also brings "Mark done" on Ed lessons without a date.
- Goal: a date set on an Ed lesson is no longer missed, a lesson without one can be marked done, and quizzes and code tasks of Ed are read inside Unidock with the owner's own results.
- Builds on: [product v4](../product/2026-12-25-product-v4.md) (P-03, P-05, P-12, P-14, P-15, P-18, P-20, P-21, P-30, P-32; H-01 to H-06), [experience spec v4](../product/exp-spec/2026-12-25-v4-screens.md) (S-03, S-04, S-06, S-07; A-10), [architecture v1](../architecture/2026-12-25-architecture-v1.md) (D-05 to D-08, D-11, D-13, D-17), probes E2d, E5 and E7 in [lms-access](../architecture/prototype/2026-12-17-lms-access.md), the [mock of all screens](../product/design-explorations/2026-12-30-all-screens-mock.html).
- Follows [plan 5](2026-12-30-unit-material.md) and takes over three rows of its "Not in this plan". It overturns nothing.
- Branch `claude/ud-20-ed-dates-quizzes-match`, from commit `1758f41`, in its own worktree. UD-20 covers this plan and its building.

## For the owner to decide

**Decisions that were missing.** The owner answered both as recommended on 2026-12-31. The first became P-32 in product v4. The second is dropped with .4: the owner says the match is not usually wrong ("一半不会配错的"). P-33 is not used.

| | Question | Answer | Needed for |
|---|---|---|---|
| 1 | An Ed lesson can have a due date and a closing date. What counts when it has only a closing date? | The closing date is then its deadline, named "Closes". With both, the due date is the deadline. Leaving it out could hide a real deadline (H-03) | .1 |
| 2 | The owner gives a unit an Ed course that already belongs to another unit. What happens? | It moves: a course on Ed belongs to one unit at most, and the dialog names the unit that loses it. In two units, its deadlines and announcements would stand there twice | .4 |

**The approval also decides**

3. **Dates come first, although the owner may see nothing of them.** In December no lesson in the five units looked at had a due date (E5). The task closes a gap in which a deadline is missed in silence; it can only be tried on made-up data until a teacher sets a date.
4. **An overdue lesson leaves Overdue only when Ed counts it as complete.** With a date it gets no "Mark done", because Ed keeps track of it (P-15, P-32). Only a lesson that is gone from Ed gets the button, as on Moodle.
5. **A lesson without a date gets "Mark done" (P-32) and is not listed in Deadlines**, not even under "without a date", or all lessons would stand there. One that had a date and lost it is listed there.
6. **A lesson with a date stands in Deadlines and in "Materials to do"**, as P-30 is written.
7. **Unidock never shows or saves a solution.** If Ed's answer holds the right answer to a question or a model solution, it is dropped while reading. Shown are the question, the choices, the owner's own answer, and whether it was right if Ed tells the student so.
8. **Of a code task: the result of the last submission with its feedback.** The code is written on Ed (owner, 2027-01-01: "写代码去ed，结果反馈这些可以在unidock上看"). This replaces "its starter code and the result", because the starter code cannot be read ("Found on the way"). The code the owner wrote is not shown either: no way to read it was found (E5).
9. Dropped with .4: **A match is corrected from a unit that is on Moodle**, as the mock draws it. The page of a unit that is only on Ed has no such entry.

## The tasks

| | Task | Priority | What can be seen when it is done | Waits for | Status |
|---|---|---|---|---|---|
| .1 | Dates of Ed lessons are deadlines | P0 | a lesson with a date stands in Deadlines, on Today and in the number on the icon; one without has "Mark done" | P-32, stored | built, waits for the owner's look |
| .2 | Quizzes of Ed are read in Unidock | P1 | a quiz slide shows its questions, own answers and what was right | a look, done | built, waits for the owner's look |
| .3 | Code tasks of Ed are read in Unidock | P1 | a code slide shows the last result and its feedback | a look, done | built, waits for the owner's look |
| .4 | Fix the match with Ed | P1 | "More", "Fix the match with Ed" on the page of a unit, and it stays that way | — | dropped |

**Why this order**: .1 comes first because a missed deadline is the worst mistake Unidock can make (P-20). **.2 is the riskiest**: it asks Ed for something Unidock has never read, in a form known only by a few field names, and many more requests come with it. If it fails, .3 most likely fails too, while .1 stands.

**Where it can be cut**: after .1.

## How it runs

- One ID, one branch, one worktree, one session. Tasks in order, one commit each, message `UD-20.1: …`. The same commit updates Status here and says what was checked and what was not.
- Before .1: take `main` into the branch, run `npm ci`, compare the file lists below with the code.
- A task changes only the files it names; anything else goes under "Found on the way".
- `python3 scripts/check.py` is green after every task. The same error after three fixes: stop and tell the owner.
- The extension is loaded from the worktree's `output/chrome-mv3` only, because its ID is fixed.
- After the last task: take `main` in again, run the checks, go through every "Done when" with evidence, report Checked and Not checked, and stop. No merge and no push.

**Rules for all**

- Nothing is sent to Ed or Moodle: no answer, no code run, no mark, and never the sign that counts as viewing.
- Timed lessons are never asked for. Nor are the questions of a lesson with a limited number of attempts, because whether asking uses one up is unknown.
- What was not read is never shown as nothing there (H-03). A list that is unreadable or suddenly empty changes nothing saved (P-21).
- All requests go through `src/connectors/gate.ts`, each new one as a named entry. Outside HTML is shown only by `src/pages/Cleaned.tsx`. No new package, permission or site.
- Made-up data in all tests, written before the code. Each look at the owner's real account needs their yes at that moment, reading only; no names, titles, unit codes, answers, marks or tokens are recorded.
- All text in English and 简体中文, everything by keyboard. A test counts only if it fails when the code is broken on purpose.

## .1 · Dates of Ed lessons are deadlines

1. **Status**: built on 2026-12-31.
   - Checked with made-up data: all of 6, except the last sentence. In the built extension, in Edge and in Chrome, with both sites replaced by made-up ones on this computer: Ed's dates while Moodle was never read, the number on the icon and its "?", a lesson that Ed calls complete, a mark by hand that sends no request, stays after a sync and ends with a date, a list that Ed refuses, and seven loads of the page in a row.
   - Not checked: the pages with the owner's data. The look for .2 found due dates on the real Ed after all, in the field for this student (`effective_due_at`) and with a zone, as the code reads them; the general field was empty. A closing date was not seen on any lesson.
2. **Waits for**: nothing. P-32 is stored.
3. **Files**: `src/connectors/` (`ed`, `ed.fixture`), `src/core/` (`deadlines`, `boxes`, `schedule`, `material`, `units`, `commands`), `src/store/` (`database`, `moodle`, `material`, `ticks`), `src/sync/run.ts`, `src/entrypoints/background.ts`, `src/pages/` (`App`, `Deadlines`, `Today`, `Unit`, `parts`, `Banners`, `drawings`, texts, styles), their tests, `tests/screens/`, `docs/agents/validation.md`.
4. **Change** (P-15, P-18, P-20, P-21, P-32, S-03, S-04, S-06, D-08, D-11):
   - The date comes from the list of lessons that each sync reads already, so there is no extra request. The date that holds for this student goes before the general one.
   - Such a lesson stands in the same boxes as Moodle's deadlines, with "Ed lesson" and how many slides are done, and opens inside Unidock. A timed one leads to Ed.
   - A complete lesson is done. A changed date says "changed from". A date that cannot be read says "Check the date on Ed". A lesson that is gone says so and stays.
   - Units that are only on Ed appear in the filter of Deadlines. A deadline therefore carries the unit's key of either site, no longer only Moodle's number.
   - A lesson without a date gets "Mark done" and "Undo", on Today and on the page of its unit. The press is kept in Unidock only. When it gets a date later, it is open again.
   - If a list of lessons was not read, Deadlines and Today say so, and the icon shows "?" instead of a number. While Moodle was never read, Ed's dates are shown all the same.
5. **Done when**: with a made-up Ed, a lesson due in three days stands on Today, in Deadlines and in the page of its unit, the icon counts it, and it leaves once Ed calls it complete. One without a date is marked done with a press, stays so after a sync, and can be undone. On the owner's account every Moodle deadline stands where it stood before.
6. **Checked by**: tests: a due date, only a closing date, both, a date of the student's own, no date, a date without a zone, a date moved, taken away, back again; complete, begun, timed, not released, gone; marked by hand, undone, marked and then given a date, and no request for the press; a unit only on Ed, on both, completed; one list of lessons unread, Ed signed out, Moodle never read; a store of the version before keeps its data and its marks. Screen tests of these by day and night, both languages, 1440 to 320 px, by keyboard, with axe. The built extension in Edge and Chrome with a made-up Moodle and Ed. By hand: the owner compares Deadlines before and after.
7. **At the same time as another**: no.

## .2 · Quizzes of Ed are read in Unidock

1. **Status**: built on 2027-01-01.
   - Checked with made-up data: all of 6, except "By hand". In the built extension, in Edge and in Chrome, with both sites replaced by made-up ones on this computer: a quiz with one answered and one open question, without a network, twelve loads in a row, a new answer that the next sync brings, no solution in anything saved, and no request for a timed or limited quiz.
   - Not checked: the page with the owner's own quizzes, and how long the first full sync takes now. Nobody has measured the one of plan 5 either.
2. **Waited for**: two things from the owner. First, a yes to a look at one finished and one open quiz without a timer: names and kinds of fields only, whether a solution is among them, how limited attempts are marked, and that the lesson's status on Ed is the same afterwards. The same look reads how Ed writes the dates of a lesson. The yes came on 2027-01-01 ("同意查看"); what was seen is under "Found on the way". Second, how long the first full sync of plan 5 took, which nobody has measured yet. It was asked for and is still open; it does not hold the work up, because the sync goes on in the next one.
3. **Files**: `src/connectors/` (`gate`, `ed`, `ed.fixture`), `src/core/` (`material`, `commands`), `src/store/` (`database`, `material`), `src/sync/run.ts`, `src/entrypoints/background.ts`, `src/pages/` (`Unit`, `Viewer`, `Cleaned`, texts, styles), their tests, `tests/screens/`.
4. **Change** (S-07, P-05, P-12, P-14, P-21, D-06, D-07, D-08):
   - A quiz slide shows its questions in order, each with the choices, "Your answer", and "Correct" or "Not correct" where Ed says so; otherwise "Not answered yet". The button is "Answer on Ed".
   - A kind of question Unidock does not know is one line with "Opens on Ed".
   - Questions are read with the text of their lesson, and own answers when the lesson's status on Ed changed or the student opens it (D-08). They come last in a sync, one at a time with the pause. "Too many requests" stops Ed, and the next sync goes on there. They are kept, so they open offline.
   - A quiz not read yet says so and can be read with one press.
5. **Done when**: the owner opens a finished quiz and finds the same questions, their own answers and the same result as on Ed; an open quiz shows its questions and no solution; Ed shows both lessons with the same status as before.
6. **Checked by**: tests: each kind of question seen in the look, an unknown one, none; answered, partly, not at all, right, wrong, not told; an answer that holds a solution, which must be neither saved nor shown; limited attempts and a timed lesson, never asked for; "too many requests" in the middle of 115 made-up lessons and the sync after it; signed out, another account. Screen tests of the slide in these states. By hand: one finished and one open quiz beside Ed.
7. **At the same time as another**: no. .3 uses its way of reading and saving.

## .3 · Code tasks of Ed are read in Unidock

1. **Status**: built on 2027-01-01, without the starter code.
   - Checked with made-up data: all of 6, except "By hand". In the built extension, in Edge and in Chrome, with both sites replaced by made-up ones on this computer: nothing handed in, still being tested, then the last of two results with its feedback, without a network, twelve loads in a row, no solution in anything saved, only the own account number asked for, and no request for a timed or limited task.
   - Not checked: the page with the owner's own tasks. The task looked at had neither tests nor feedback, so how Ed writes feedback and the states other than "submitted" are known only from its public web program.
2. **Waited for**: the yes to a look at one finished code task ("同意查看"), and the owner's word on going on without the starter code (8 above), both on 2027-01-01.
3. **Files**: the same as .2.
4. **Change** (S-07, P-12, P-14, D-06, D-08):
   - Below its instructions a code slide shows the last submission: how it stands, how many tests passed, when it was handed in, and the feedback with its mark. Feedback is shown only when Ed's own page shows it to the student; what Unidock cannot show of it is named. Without a submission: "Nothing submitted yet". The button is "Open the code on Ed".
   - Submissions are asked for with the number of the owner's own account only; that is the account Ed named for the sign-in, and an answer that holds somebody else's is not read.
   - Read, kept and tried again as in .2.
5. **Done when**: the owner opens a code task they handed in and sees the same result and feedback as on Ed.
6. **Checked by**: tests: no submission, one, several of which the last counts, one still being tested, one without tests; feedback as text, in Ed's own form, hidden by Ed, not marked yet, or in a form that is not known; what the tests expect, neither saved nor shown; somebody else's submission, refused; feedback with HTML in it, shown as text. Screen tests, with long lines at 320 px and by keyboard. By hand: one finished task beside Ed.
7. **At the same time as another**: no.

## .4 · Fix the match with Ed

Dropped by the owner on 2026-12-31. What follows is kept for the day it is needed.

1. **Status**: dropped.
2. **Waits for**: a product decision on what happens to a course that belongs to another unit (question 2).
3. **Files**: new `src/pages/Match.tsx`. Changed: `src/core/` (`units`, `announcements`, `jobs`, `commands`), `src/store/` (`database`, `units`, `ed`, `moodle`, `material`, `announcements`), `src/sync/run.ts`, `src/entrypoints/background.ts`, `src/pages/` (`App`, `Unit`, texts, styles), their tests, `tests/screens/`.
4. **Change** (P-03, P-18, P-19, A-10, S-06):
   - The page of a unit gets "More", with "Fix the match with Ed" and "Move to Completed". The dialog lists the courses on Ed and "No course on Ed", with the present one chosen.
   - What was chosen goes before the match by unit code everywhere: lessons, announcements, deadlines, the filter, Manage units. It outlasts every sync and update. No sync changes it.
   - A course set free stands alone as a unit of its own again. Nothing read is deleted.
   - When the two were in different groups, the later press counts, as now.
   - A chosen course that leaves Ed: the unit goes on with Moodle alone, and the choice holds if the course comes back.
5. **Done when**: the owner parts a unit from its Ed course, sees two units, puts them together again, and sees one; after "Sync now" and a restart of the browser it is still so.
6. **Checked by**: tests: right, wrong and no match by code; "No course on Ed"; a course that belongs to another unit; two units with the same code; a completed one; a course that leaves and comes back; another account; a store of the version before; and that no deadline is lost or doubled by a correction. Screen tests of the menu and the dialog, by keyboard: it takes the focus, Escape closes it, the focus goes back. By hand: the steps under "Done when".
7. **At the same time as another**: no. It is the last.

## Not in this plan

| Left out | Why now | Comes |
|---|---|---|
| "Done" on Ed slides and Moodle material, sent there | never tried (D-10) | with the marks |
| Answering a quiz, running code | stays on Ed (R-09, PN-02) | not planned |
| The starter code, and the code the owner wrote | no way to read them without changing something was found (E5, "Found on the way") | when one is found |
| Fixing the match with Ed (P-03) | not usually wrong (owner) | when a wrong match is seen, or before anyone else uses it |
| Ed Resources, reading lists | none with content was ever seen | when one is seen; until then a link |
| Deleting the saved data of a completed unit (A-16) | removing the extension deletes everything until then | before anyone else uses it |

**Later plans.** The order of plan 5 stays. None may run beside this one, since all change the same pages. Only the test of the marks may, because it writes no code in `src/`; it needs the owner's yes each time.

| Result | Waits for |
|---|---|
| Grades with the course total; "New grades" joins Today | this plan; a read-only look at percentages in more units |
| Done and read marks go to Moodle and Ed | the test of the marks |
| Videos, search, Student support | this plan |
| Ready for others | the plans above |

## What could go wrong

| Risk | Seen in | Then |
|---|---|---|
| Asking for the questions changes something on Ed | .2, the look | .2 is dropped, a quiz keeps its line with "Opens on Ed", and the owner is told |
| Too many requests: a rough estimate from E2d and E3 is 300 more in the first sync, and Ed refused at about 250 quick ones (E7) | .2 | it goes on in the next syncs; if a day is not enough, a quiz is read only when it is opened, which needs a change of D-08 and the owner's yes |
| Changing the key of a unit in deadlines moves or loses a Moodle deadline | .1 | the tests of plans 1 to 5 must stay green unchanged in what they expect; otherwise stop |
| The owner's check of plan 5 finds a fault in lessons or weeks | before .2 | it is repaired first, as a task of its own |

## Found on the way

- `src/pages/ink.tsx` was not in the file list of .1. It holds the drawing and the name of each kind, so "Ed lesson" had to be added there.
- A page that reads many things from the store one after another can lose its transaction in the browser, and then says that the saved data cannot be opened. Seen in the first build of .1, in about half of all loads, and gone since the overview is read in one step (42 loads in Edge and Chrome). The tests in Node.js do not show it, not even when the code is broken on purpose. Only the built extension with saved data of both sites does.
- After the update, the lists of lessons saved before count as not read until the next sync, because nobody had looked at the dates in them. So the icon can show "?" and Deadlines can name units for a moment (H-03).
- Until Moodle was read for the first time no unit has a page in Unidock, so a lesson with a date leads to Ed then.
- **The look at quizzes on Ed (2027-01-01, the owner's own session in ego-browser, reading only, names and kinds of fields).** Three were looked at instead of two: the open one that was found first turned out to be answered, so one without answers was looked for.
  - The questions and the answers are two requests. Questions seen: one or several of a list (`multiple-choice`) and `true-false`. Ed's own public web program names eight more kinds and numbers the choices from 0.
  - Once a question is answered, Ed sends the solution and an explanation with it. Before that it sends neither. Unidock drops both while reading.
  - Whether an answer is right is a field of the answer, and Ed's own page shows right and wrong by it.
  - A limit to the attempts is a property of the lesson (`kind`, `attempts`, `attempts_remaining`). Only when all three clearly say "none" are questions asked for.
  - How each lesson stands on Ed was the same before and after, in all lists.
- **The look at a code task on Ed (2027-01-01, the same way, one finished task).**
  - Ed's answer about the task holds its instructions and settings, but **no starter code**. Probe E2d says it does; it had only looked at whether the request was answered. In Ed's own public web program the files come over a live connection to a workspace, which starts with a request that is not a plain read (`POST /challenges/{id}/connect`). Whether that creates something on Ed is unknown, so Unidock does not do it (R-09).
  - The list of the owner's own submissions can be read: time, state, feedback, and how many tests passed of how many. The task looked at had no tests, so both numbers were empty; E5 saw them filled.
  - How each lesson stands on Ed was the same before and after.
- Ed sends feedback to the student's own sign-in also when its page hides it, or when a mark is still to come. So when there is feedback, Unidock asks for the settings of the task as well and keeps the feedback only when Ed's page would show it.
- The lessons with code tasks are read once more after the update, because the numbers of the tasks were not kept before. Until then their slides stay as they were.
- New feedback on a task that is already done is seen when the student opens the lesson, or after a week, for the same reason as with quizzes below.
- Of a kind of question that Unidock does not know not even the words are kept: some kinds have the solution among them.
- An answer changed on Ed without a change in how the lesson or the slide stands is seen when the student opens the lesson, or after a week. Asking each time would cost two requests for every quiz in every sync.
