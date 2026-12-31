# Development plan 5: the page of a unit, its material and Ed lessons

- State: approved by the owner 2026-12-30 ("批准计划", UD-19). The three decisions it had left open were approved the same day (P-30, P-31, D-22). All five tasks are built. Finished: the owner signed it off 2026-12-31 ("签字，合并到 main").
- Goal: the owner opens a unit, sees its material week by week, and reads it inside Unidock, Ed lessons included.
- Builds on: [product v4](../product/2026-12-25-product-v4.md) (P-03, P-05, P-08, P-12, P-14, P-15, P-17, P-18, P-21, P-25; H-02 to H-06), [experience spec v4](../product/exp-spec/2026-12-25-v4-screens.md) (S-06, S-07, G-02 to G-09), [architecture v1](../architecture/2026-12-25-architecture-v1.md) (D-05 to D-08, D-10, D-13, D-17, D-19), the [mock of all screens](../product/design-explorations/2026-12-30-all-screens-mock.html).
- Follows [plan 4](2026-12-29-today-settings-sign-in.md) and takes over from its "Not in this plan": the unit page, Ed lessons, "New materials". It overturns nothing.
- Branch `claude/ud-19-unit-material`, from commit `ac301a4`, in its own worktree. UD-19 covers this plan and its building.

## For the owner to decide

**Decisions that were missing**, all approved by the owner on 2026-12-30:

| | Question | Answer | Used in |
|---|---|---|---|
| 1 | Which material does Today list? | all that is not marked done, not only what is new ([P-30](../product/2026-12-25-product-v4.md)) | .5 |
| 2 | Where do Ed lessons stand? | in Moodle's week when both names carry the same week number, otherwise under their own module ([P-31](../product/2026-12-25-product-v4.md)) | .4 |
| 3 | May PDFs come from Moodle's file store? | yes, from this one address, only when the student opens the file ([D-22](../architecture/2026-12-25-architecture-v1.md)). The look at a PDF's address is no longer needed | .3 |

**The approval also decides**

4. **The unit page starts with three of its five parts**: Materials, Announcements, Deadlines. Grades and Videos appear with their own plans and are not shown empty.
5. **Tracked material has no "Done" button yet.** Sending a mark was never tried (D-10). Unidock shows what Moodle and Ed count as done, and progress counts only what they track. Material that Moodle does not track gets "Mark done" in .5, kept on the device only (P-30).
6. **Quiz and code slides of Ed are shown in part**: a code task with its instructions, a quiz with its name, both with "Opens on Ed". Questions, starter code and own results come in the next plan, or .4 would be too large for one commit.
7. **A video is one line** with its name and the way to it, until the video plan.
8. **Weeks stand as in the mock**: latest first, Moodle's opening section last, sections without anything left out. The page opens on the week Moodle marks as current, otherwise on the latest one with something open to the student.
9. **A web link opens in a new tab through Moodle**, as a click there does, so Moodle may count it as viewed.

## The tasks

| | Task | Priority | What can be seen when it is done | Waits for | Status |
|---|---|---|---|---|---|
| .1 | The page of a unit, week by week | P0 | a unit in the menu opens; every item stands in its week, with what is done | nothing | built 2026-12-30 |
| .2 | Moodle's texts are read in Unidock | P0 | text stands in the weeks; a page opens inside Unidock; a folder opens in place | .1 | built 2026-12-30 |
| .3 | Moodle's PDFs open in Unidock | P1 | a press on the slides shows them, without a Moodle tab | .2 | built 2026-12-30 |
| .4 | Ed lessons are read in Unidock | P0 | a lesson opens with its slides on the left and the page on the right | .2 | built 2026-12-30 |
| .5 | Today lists the material still to do | P1 | "Materials to do" on Today, the current week first | .4 | built 2026-12-31 |

**Why this order**: .2 is the riskiest. It reads a kind of page Unidock has no reader for, and only that page says which items Moodle ticks just by being viewed. Without that, the background may read no page text at all (P-15 rule 4). It needs .1 to show anything, and .1 rests on a data call that works already. .3 uses the viewer of .2, and so does .4.

**Where it can be cut**: after .3 the owner has all of Moodle's material. If the day runs out there, .4 becomes a plan of its own.

## How it runs

- One ID, one branch, one worktree, one session. Tasks in order, one commit each, message `UD-19.1: …`. The same commit updates Status here and says what was checked and what was not.
- Before .1: take `main` into the branch, run `npm ci`, compare the file lists below with the code.
- A task changes only the files it names; anything else goes under "Found on the way".
- `python3 scripts/check.py` is green after every task. The same error after three fixes: stop and tell the owner.
- The extension is loaded from the worktree's `output/chrome-mv3` only, because its ID is fixed.
- After the last task: take `main` in again, run the checks, go through every "Done when" with evidence, report Checked and Not checked, and stop. No merge and no push.

**Rules for all**

- Nothing is sent to Moodle or Ed. The only trace is what opening leaves: Moodle logs a view, and ticks "viewed" on items set up that way, only on the student's own press (P-15 rule 4).
- What was not read is never shown as nothing there (H-03). A list that is unreadable or suddenly empty changes nothing saved (P-21).
- Never fetched: forum discussions, participant lists, group lists (N-05), and the content of timed Ed lessons, because whether reading starts the clock is unknown.
- All requests go through `src/connectors/gate.ts`; outside HTML is shown only by `src/pages/Cleaned.tsx`. No new package.
- Made-up data in all tests, written before the code. Each look at the owner's real account needs their yes at that moment, reading only; no names, titles, unit codes, marks or tokens are recorded.
- All text in English and 简体中文, everything by keyboard, nothing underlined. A test counts only if it fails when the code is broken on purpose.

## .1 · The page of a unit, week by week

1. **Status**: built 2026-12-30. Checked with made-up data in the tests and in the installed Edge. Not checked: the loaded extension, a real sync, the owner's unit beside Moodle, and whether `/lessons` is the address of Ed's lessons.
2. **Waits for**: nothing.
3. **Files**: new `src/core/material.ts`, `src/store/material.ts`, `src/pages/Unit.tsx`, with tests. Changed: `src/connectors/moodle.ts` and `moodle.fixture.ts`, `src/core/` (`commands`, `jobs`, `units`), `src/store/` (`database`, `moodle`), `src/sync/run.ts`, `src/entrypoints/background.ts`, `src/pages/` (`App`, `SidePanel`, `Units`, `Announcements`, `Deadlines`, `parts`, `drawings`, texts, styles), their tests, `tests/screens/`, `docs/agents/validation.md`.
4. **Change** (S-06, P-03, P-14, P-15, P-18, P-21):
   - The units of this semester stand in the menu and open their page; completed ones open from Manage units.
   - Sections and items are saved from the data call that each sync makes already, so there is no extra request.
   - On top: code, name, progress, "Open on Moodle" and "Open on Ed", and "Move to Completed". Below: Materials, with the next deadline and the newest announcement; Announcements and Deadlines of this unit alone.
   - Each item shows its kind and its state on Moodle, and opens on Moodle for now. An item that disappears stays, with "No longer on Moodle".
   - A completed unit says "Completed, updated {time}. It no longer updates by itself.", with "Sync now" and moving it back.
   - Until .4 the page says that Ed lessons are not read yet, with the way to Ed.
5. **Done when**: the owner opens a unit from the menu, and its weeks and items are the ones Moodle shows, in Moodle's order within a week, with the same ones ticked.
6. **Checked by**: tests: no sections, hidden and restricted items, an empty answer after a full one, an item gone, a completed unit synced alone, a unit only on Ed, a store of the version before keeps its data. Screen tests of these and of G-02 to G-05, by day and night, both languages, 1440 to 320 px, by keyboard, with axe. By hand: the owner compares one unit with Moodle.
7. **At the same time as another**: no. Every later task fills this page.

## .2 · Moodle's texts are read in Unidock

1. **Status**: built 2026-12-30, after one look at a real section page and a real text page (structure only). Checked with made-up data in the tests and in the installed Edge. Not checked: the loaded extension and a real sync; a text beside Moodle's own page; how Monash's pages mark an item that Moodle ticks by viewing, and a folder's page, which both come from Moodle's public source; the page of the opening section, whose address has no number.
2. **Waits for**: .1. First of all, with the owner's yes: a look at one real section page and one real text page, for their structure only.
3. **Files**: new `src/connectors/moodle-material.ts`, `src/pages/Viewer.tsx`, with tests. Changed: `src/connectors/` (`gate`, `moodle`, `moodle.fixture`), `src/core/` (`material`, `jobs`, `commands`), `src/store/` (`database`, `material`), `src/sync/run.ts`, `src/entrypoints/background.ts`, `src/pages/` (`App`, `Unit`, `Cleaned`, `parts`, `drawings`, texts, styles), their tests, `tests/screens/`.
4. **Change** (S-06, S-07, P-05, P-12, P-14, P-15 rule 4, P-21, D-07, D-08, D-13):
   - Each section page is read after deadlines and announcements: the text between the items, and how each item is completed.
   - Page texts are read when new or changed, when opened, and otherwise once a week. They are kept, so they open offline.
   - An item that Moodle ticks by viewing is never read by the background. It says "Opens when you view it, because viewing counts on Moodle". When the way of completion could not be read, the item is treated the same.
   - A folder opens in place and lists its files; each opens on Moodle.
   - A part that cannot be shown is one line with its name and "Opens on Moodle". Material not read in 3 syncs is named (G-09).
5. **Done when**: the owner opens a text page inside Unidock and it says what Moodle's page says, pictures included; with the network off it still opens. A week shows the text that stands between its items on Moodle.
6. **Checked by**: tests: each way of completion, an unknown one, a changed page layout, signed out in the middle, another account, a sync stopped and continued, scripts and forms in a text; and that a full sync requests no item that is ticked by viewing. Screen tests of the viewer in the states of S-07. By hand: the owner compares one week and one page with Moodle; what Moodle ticks as done is the same before and after a sync.
7. **At the same time as another**: no. .3 and .4 use its viewer.

## .3 · Moodle's PDFs open in Unidock

1. **Status**: built 2026-12-30. Checked with made-up data in the tests, and as the built extension in Edge and Chrome with a made-up Moodle: a sync, PDFs from both addresses and in a folder, a refused address, a download that breaks off, signed out, nothing kept. Not checked: a real PDF of Monash, which the owner opens in Chrome; whether Monash's Moodle sends a file on the way Moodle's public source does.
2. **Waits for**: .2.
3. **Files**: `src/connectors/gate.ts` with its test, `src/university/monash.ts`, `src/core/commands.ts` with its test, `src/entrypoints/background.ts`, `src/pages/` (`Viewer`, `Unit`, texts, styles), `wxt.config.ts`, `permissions.json`, `scripts/check_permissions.py`, `scripts/check_layers.py`, `tests/screens/`; both READMEs, for the added address.
4. **Change** (S-07 "Moodle file", P-05, A-07, D-06, D-13, D-22):
   - A PDF is fetched when the student opens it, shown in the browser's own viewer inside the page, and not saved. The same for a PDF in a folder.
   - It may come from Moodle, or from its file store when Moodle sends the request on. Any other address is refused, and the page names that site.
   - Any other file shows its name, its size where Moodle gives it, and "Download".
   - Offline: "Needs a connection".
5. **Done when**: the owner presses the slides of a week and reads them inside Unidock, and Tab leads in and out of them.
6. **Checked by**: tests: a PDF, another kind of file, one that Moodle refuses, signed out, a redirect to an address that is not allowed, a very large file. The built extension in Edge and Chrome with a made-up Moodle. By hand: one real PDF, opened by the owner in Chrome.
7. **At the same time as another**: no. .4 changes the same files.

## .4 · Ed lessons are read in Unidock

1. **Status**: built 2026-12-30, after one look at a real lesson list and one lesson without a timer (names and kinds of fields only). Checked with made-up data in the tests, and as the built extension in Edge and Chrome with a made-up Moodle and Ed: a sync, a text, a PDF from Ed's file host, a refused one, one on another site, a timed lesson that is never asked for. Not checked: a real lesson beside Ed's own page, and that its status on Ed stays the same; a real PDF of a lesson; how long the first full sync takes; the address of one slide on Ed.
2. **Waits for**: .2; not for .3. First of all, with the owner's yes: a look at one lesson, for the names of its fields only.
3. **Files**: `src/connectors/` (`gate`, `ed`, `ed.fixture`), `src/core/` (`material`, `jobs`, `commands`), `src/store/` (`database`, `ed`, `material`), `src/sync/run.ts`, `src/entrypoints/background.ts`, `src/pages/` (`Unit`, `Viewer`, `Cleaned`, `parts`, `drawings`, texts, styles), their tests, `wxt.config.ts`, `permissions.json`, `scripts/check_permissions.py`, `tests/screens/`, both READMEs.
4. **Change** (S-06, S-07, P-05, P-14, P-15, P-31, D-06, D-08, D-13):
   - Each sync reads the lesson lists; the text of a lesson when it is new or changed, when opened, and otherwise once a week. One request at a time with a pause; "too many requests" stops Ed until the next sync, which goes on where it stopped.
   - Lessons are read without the sign that counts as viewing on Ed.
   - Lessons stand in Moodle's week when both names carry the same week number, otherwise under their own module (P-31), and their slides count in its progress.
   - The viewer: slides on the left with what is done, the page on the right, previous and next, "Open on Ed". Texts and PDFs inside, quiz and code as decided above. Below 800 px the list folds into a bar.
   - A timed lesson shows its length and "Start on Ed". One not released says "Not released yet".
   - Ed's file host, already named in D-06, may now also give PDFs. The installing steps say so.
5. **Done when**: the owner opens an Ed lesson from a unit and pages through its text and PDF slides without opening Ed, and Ed still shows the lesson with the same status as before.
6. **Checked by**: tests: the same week number, none, two that fit, another number; each kind of slide, an unknown one, timed, not released, lessons switched off, "too many requests" in the middle of 115 made-up lessons, a sign-in that ends; and that no request carries the viewing sign or asks for a timed lesson. Screen tests of S-07's lesson states. By hand: one real lesson; how long the first full sync takes.
7. **At the same time as another**: no.

## .5 · Today lists the material still to do

1. **Status**: approved by the owner 2026-12-31 ("同意，开始做"), built the same day. Checked with made-up data only: every rule by a test that fails when the rule is broken, every state on screen, and the built extension in Edge and Chrome with a made-up Moodle and Ed. Not checked: the list beside the owner's own unit on Moodle, which is theirs to compare.
2. **Waits for**: .4, because an Ed lesson is one item of the list.
3. **Files**: `src/core/` (`material`, `commands`), `src/store/` (`material`, `ticks`), `src/entrypoints/background.ts`, `src/pages/` (`Today`, `Unit`, `App`, `parts`, texts, styles), their tests, `tests/screens/`.
4. **Change** (S-03, P-30, P-15, P-18):
   - Today gets a panel "Materials to do" below what it shows now. It lists this semester's material that is not done, from all units, however old.
   - Order: Moodle's current week, then earlier weeks going back, then later ones; within a week as on Moodle. Four show, then "Show {n} more".
   - Each row has the name, the unit and the week, and opens as in the unit's page.
   - Left out: assignments and quizzes, what is not open yet, what is no longer on the site, and texts that stand between two items, because there is nothing to open. The last one is not in P-30; the owner approved it with this task.
   - What Moodle does not track has "Mark done" on Today and in the unit's page, with "Undo" in both, so it can be taken back later too. It is kept on the device; nothing is sent. The button in the unit's page is not in P-30 either, and was approved the same way.
   - What Moodle or Ed tracks has no button and leaves the list when the site says it is done. Opening something never marks it done.
   - A unit whose material was not read says so in the panel. An empty list says "Nothing left to do" only when all units were read.
5. **Done when**: the owner sees on Today the material they have not finished, presses "Mark done" on one that Moodle does not track, and it leaves the list and stays away after the next sync.
6. **Checked by**: tests: the order with a current week, without one and with two units; each thing that is left out; tracked and not tracked; a mark, undo, and a mark that outlasts a sync and an update of the store; a unit moved to Completed; a unit that could not be read; an item that Moodle begins to track after it was marked; and that no request is made by a mark. Screen tests of the panel empty, with four, with a hundred, by day and night, both languages, 1440 to 320 px, by keyboard, with axe. By hand: the owner compares the list with one unit on Moodle.
7. **At the same time as another**: no. It is the last.

## Not in this plan

| Left out | Why now | Comes |
|---|---|---|
| Ed quiz questions, starter code, own results | needs further requests for each slide | next plan |
| Ed lesson dates in Deadlines, on Today and on the icon | no lesson in the five units looked at had a due date (probe E5), so it could only be tried on made-up data. **Until then a date set on Ed is not in Unidock** | next plan |
| Correcting a match between Moodle and Ed (A-10) | not needed to read | next plan |
| Deleting the saved data of a completed unit (A-16) | removing the extension deletes everything until then | before anyone else uses it |
| "Done" on material, sent to Moodle and Ed | never tried (D-10) | with the marks |
| Videos in place, the Videos part | needs players and Echo360's sign-in | with the videos |
| Reading lists (Leganto), Ed Resources | no working one was ever seen | when one is seen; until then a link |

**Later plans.** The order of plan 4 stays; the one addition is the first row. None may run beside this plan, since all change the same pages. Only the test of the marks may, because it writes no code in `src/`.

| Result | Waits for |
|---|---|
| The rest of Ed lessons: questions, own results, their dates; correcting a match | this plan |
| Grades with the course total; "New grades" joins Today | this plan; a read-only look at percentages in more units |
| Done and read marks go to Moodle and Ed | the test of the marks |
| Videos, search, Student support | this plan |
| Ready for others | the plans above |

## What could go wrong

| Risk | Seen in | Then |
|---|---|---|
| Monash's section page does not say reliably how an item is completed | .2, the look | no page text is read by the background; each is read when opened. The owner is told, because then less is readable offline (P-05) |
| Ed refuses during the first sync | .4 | it goes on in the next sync; lessons not read yet say so |
| The first sync takes much longer than now | .2, .4 | deadlines and announcements still come first; the time is measured and reported |
| A PDF cannot be shown inside | .3 | name and "Open on Moodle" |
| A task is too large for one commit | any | it is split here, and the new part gets the next number |

## Found on the way

- Moodle can put sections inside sections. Seen in the look before .2: at Monash one page holds a week with all sections inside it, so a week is one row on the left, and the sections inside it are headings on the right.
- A unit can have over 30 section pages. Reading each in every sync would be hundreds of requests every half hour, so a section page is read when its items changed, when something on it was missed, and otherwise once a week, like the texts. An edited text between two items can thus be up to a week old; opening the unit does not read it anew.
- A way of completion is recognised by Moodle's English words. In another language of Moodle, an item with conditions counts as "not known" and waits for the student.
- The background does not read an item when the data call and the section page disagree on whether Moodle keeps track of it.
- All screen tests in three browsers at once use up the memory of this computer. In two they take four minutes, as in one; see [validation](../agents/validation.md).
- D-22 says that the page names the site a refused PDF lies on. The browser does not tell an extension where a request was sent on to, so the page says only that it is a site Unidock may not read, with "Open on Moodle". To name it, the extension would have to ask for one more permission, `webRequest`. Open for the owner.
- Whether a file is a PDF is known only once it is opened: Moodle's list gives a name and "file". So every file opens a page in Unidock, and one that is no PDF then shows its name, size and "Download".
- "Download" is a link to Moodle. A kind that the browser can show itself, such as a picture, opens in a new tab instead of being saved.
- After the browser was started, its PDF viewer takes 2 to 4 seconds to draw the first PDF. Chrome's viewer shows a number of its own in place of the file's name; the name stands above it.
- An open lesson had no address of its own, because .4 did not name `src/pages/App.tsx`. The owner allowed that one file on 2026-12-31 ("允许"), only for this. Now a reload and the browser's "Back" stay in the lesson and on its slide. Going from slide to slide adds no steps, so one step back leaves the lesson.
- Ed's list has a field for the time of a change, and it was empty for every lesson looked at. So a lesson whose text was edited is read again only when its name, number of slides or state changes, when it is opened, or after a week.
- Lessons and slides that Ed marks as hidden or not listed are left out.
- Ed gives a length also for lessons without a timer, and does not name its unit. Unidock takes it for minutes, and shows it only for a timed lesson and only up to 600.
- When Ed refuses more requests while lessons are read, Ed itself still counts as up to date, because the announcements were read. The page of the unit names a lesson that was missed three times.
- A PDF over 200 MB is not opened, only offered for download: it would fill the memory of the page.
- What stands in no week of Moodle, such as a lesson under its own Ed module, comes last on Today: it has no place in "current, earlier, later". P-30 does not say so.
- An item has one mark (P-15). "Mark done" on a package or a tool that also has a deadline therefore marks that deadline too, and the other way round. A package with a mark on Moodle after its deadline is off the list as well (P-26).
- "Mark done" on Today leaves the row in its place with "Undo" until the next mark or until the page is left; later it can be taken back in the page of its unit.
- Until Ed was read for the first time, "Ed" is named as not read in the panel, also when the owner has no unit on Ed yet.
