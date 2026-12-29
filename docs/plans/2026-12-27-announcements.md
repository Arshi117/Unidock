# Development plan 2: announcements, and only this semester's units

- State: approved by the owner 2026-12-27 ("批准计划", UD-15). All five are done; owner 2026-12-27: "UD-15 完成".
- Goal: the owner reads all staff announcements of this semester's units from Ed and Moodle on one page, sees which are unread, and finished units no longer fill Deadlines.
- Builds on: [product v4](../product/2026-12-25-product-v4.md) (P-14 row 2, P-03, P-06, P-12, P-17, P-18, P-21), [experience spec v4](../product/exp-spec/2026-12-25-v4-screens.md) (S-05, S-11, G-02 to G-05, G-09), [architecture v1](../architecture/2026-12-25-architecture-v1.md) (D-05 to D-08, D-10, D-13, D-17), the [mock of all screens](../product/design-explorations/2026-12-25-all-screens-mock.html), probe [E7](../architecture/prototype/2026-12-17-lms-access.md).
- Follows [plan 1](2026-12-25-deadlines-first.md) and takes over two rows of its "Not in this plan": sorting units, and Ed with its announcements. It overturns nothing there.
- Branch `claude/ud-15-announcements`, from commit `670f883`. The ID UD-15 covers this plan and its building.

## For the owner to decide

**Missing decisions**

| What | Who decides | What waits for it |
|---|---|---|
| May one read mark be tried on your own account: one Moodle announcement (cannot be undone), one Ed announcement (and back)? D-10 allows no sending before that | the owner | the buttons "Mark read" and "Mark all read". Nothing in this plan |

**The approval also decided**

1. **Announcements come before Today.** Today shows unread announcements, so built first it would stand half empty.
2. **There is no "Mark read" button yet.** Read and unread are taken from Ed and Moodle; to mark one read, open it there, and the next sync takes it over. One gap until the button exists: a Moodle announcement that grew old before Unidock saw it read stays unread here (P-06).
3. **The session goes on from task to task by itself.** It stops after .2, because .3 rests on it, and after .5. In plan 1 it stopped after every task.
4. **The icon counts deadlines only until .5.** From .5 it adds unread announcements, and shows "?" while Ed is signed out (D-08).

## The five tasks

| | Task | Priority | What can be seen when it is done | Waits for | Status |
|---|---|---|---|---|---|
| .1 | Sort units | P0 | finished units moved to Completed are gone from Deadlines and from the number on the icon | nothing | done; owner 2026-12-27: "UD-15 完成" |
| .2 | Connect Ed | P0 | Ed stands beside Moodle with its state; Manage units shows which units are on Ed too | .1 | done; owner 2026-12-27: "UD-15 完成" |
| .3 | Ed's announcements | P1 | a page with the staff announcements from Ed, to read in full | .2 | done; owner 2026-12-27: "UD-15 完成" |
| .4 | Moodle's announcements | P1 | the same page holds those from Moodle too, by date | .3 | done; owner 2026-12-27: "UD-15 完成" |
| .5 | The page as designed | P2 | filters, every state of the mock, and unread ones counted on the icon | .4 | done; owner 2026-12-27: "UD-15 完成" |

**Why this order**: .1 first, because every later reader asks only for this semester's units, and Ed refuses requests that come too fast (E7). Then the riskiest, .2: if Unidock cannot get and keep Ed's sign-in, .3 and every later plan about Ed fall away. Moodle comes after Ed because that sign-in already works.

## How it runs

- One ID, one branch, one worktree, one session. The tasks are `UD-15.1` to `UD-15.5`, one commit each, message `UD-15.1: …`. The same commit updates Status here and says what was checked and what was not.
- One task at a time, in order. A task changes only the files it names; anything else goes under "Found on the way".
- `python3 scripts/check.py` is green after every task. If a check fails: read the first error, change something, run again. The same error after three fixes: stop and tell the owner.
- A new worktree needs `npm ci` first. The extension is loaded from one folder only, because its ID is fixed: load the worktree's `output/chrome-mv3` in place of the one from `main`.
- If the session ends early, the next one goes on from Status and "Found on the way".
- After .5: take `main` into the branch, run the checks, go through every "Done when" with evidence, and report Checked and Not checked. No merge and no push before the owner says the task is done.

**Rules for all five**

- Nothing is sent to Moodle or Ed. Every request only reads, and there is no button that looks like a mark.
- Of Ed's staff threads only those of type "announcement" are kept; the others are dropped before anything is saved. No other Moodle forum is opened (N-05).
- What cannot be read is never taken for "nothing there" (H-03). When Ed fails, Moodle goes on, and the other way round.
- Made-up data in all tests, written before the code. Real data only in the owner's browser, reading only; no names, titles or counts are recorded.
- All text in English and 简体中文; everything by keyboard.

## .1 · Sort units

1. **Status**: done 2026-12-27, signed off by the owner. What was tried by hand stands in the [progress record](../progress/2026-12-27-ud15-announcements.md); "Not checked" below is from before that try.
   - Checked with made-up data: all of 6 except the last sentence. Also: a unit moved during a sync, a move after the browser was closed (in the tests' stand-in database), and that a sync overwrites nothing of a completed unit.
   - Not checked: the loaded extension in a browser, and the owner's own units.
2. **Waits for**: nothing.
3. **Files**: new `src/core/units.ts`, `src/store/units.ts`, `src/pages/Units.tsx`, with tests. Changed: `src/core/commands.ts`, `src/core/deadlines.ts`, `src/core/jobs.ts`, `src/core/schedule.ts`, `src/store/database.ts`, `src/store/moodle.ts`, `src/sync/run.ts`, `src/entrypoints/background.ts`, `src/pages/` (`App`, `SidePanel`, `Deadlines`, texts, styles), `tests/screens/`.
4. **Change**:
   - The page Manage units (S-11): two groups with their counts, one button to move a unit either way (A-15), and when a completed unit was last updated. All units start in "This semester" (P-18).
   - The side panel leads to Deadlines and Manage units.
   - A completed unit leaves Deadlines, the unit filter, the icon and the automatic sync. Nothing of it is deleted.
   - Moved back, it is read at once; until then it counts as not read, so the icon shows "?" instead of a number that is too low.
   - A completed unit that is not read is not "suddenly empty" for the check (P-21).
5. **Done when**: the owner moves their finished units to Completed and their old work is gone from Overdue; after a browser restart they are still there; one moved back has its deadlines again after the sync.
6. **Checked by**: tests: a new unit starts in "This semester"; a deadline next week in a completed unit appears nowhere; no request is made for a completed unit; saved data of version 0.5.0 survives. Screen tests with 0, 4 and 20 units, day and night, by keyboard. By hand on the owner's units.
7. **At the same time as another**: no. .2 to .5 read by its groups.

Not here: opening a unit, and "Sync now" for a completed one. Both belong to the unit page.

## .2 · Connect Ed

1. **Status**: done 2026-12-27, signed off by the owner. What was tried by hand stands in the [progress record](../progress/2026-12-27-ud15-announcements.md); "Not checked" below is from before that try.
   - Looked at first, on the owner's account with their yes, reading only: Ed answers 401 without a sign-in and with an altered one. Whether it also refuses the old sign-in after the student signs out was not tried, so Unidock deletes its copy as soon as Ed's page has none.
   - Seen there too: the semester stands in Ed's own fields and often in the code as well. Where the two disagree, the code agrees with Moodle, so it goes first. With this rule each of the owner's Ed courses that has a unit code matched exactly one Moodle course.
   - Checked with made-up data: all of 6 except the last sentence. Also the built extension in Edge and in Chrome, with both sites replaced by made-up ones on this computer: not connected, connected after a sign-in on Ed's page, another account and back, refused while Moodle goes on, signed out on Ed's page.
   - Not checked: the loaded extension with the real Ed and Moodle, and that Ed's sign-in lasts from day to day.
2. **Waits for**: .1.
3. **Files**: new `src/entrypoints/` (a script for `edstem.org`), `src/connectors/ed.ts`, its made-up answers, `src/store/ed.ts`, with tests. Changed: `src/connectors/gate.ts`, `src/core/units.ts`, `src/core/commands.ts`, `src/core/jobs.ts`, `src/store/database.ts`, `src/store/moodle.ts`, `src/sync/run.ts`, `src/entrypoints/background.ts`, `src/university/monash.ts`, `src/pages/` (`App`, `SidePanel`, `Banners`, `Units`, texts, styles), `wxt.config.ts`, `permissions.json`, `scripts/check_layers.py`, `tests/screens/`.
4. **Change**:
   - First of all, look on the owner's account, reading only, at how Ed answers when signed out (not proven, D-09).
   - A small script on `edstem.org`, and only there, takes Ed's sign-in token when the owner has Ed open and reads nothing else. The token lies in extension storage closed to such scripts (D-06).
   - The gate gets Ed's address and one request: the account with its courses. One request at a time, with a pause of 0.5 seconds (D-08).
   - An Ed course and a Moodle course with the same unit code and semester become one unit and keep its group. Without exactly one match the course stands alone (P-03).
   - Another Ed account hides everything saved, like another Moodle account (P-17).
   - Each site has its own jobs, result and message: signed out (G-02), can't be read (G-03).
   - New permissions: the site `edstem.org` and `storage`.
5. **Done when**: the owner opens Ed once and comes back: Unidock says Ed is signed in, and Manage units shows each unit once, with where it is found. Signed out of Ed, the page asks to sign in to Ed while Deadlines goes on updating.
6. **Checked by**: tests of the gate (every other address on Ed is refused), of matching (same code in two semesters, a course for two units, no code), and of the reader: normal, empty, altered, signed out, too many requests, another account. The token appears in no page, message or error text. By hand in Chrome and Edge.
7. **At the same time as another**: no. .3 uses its connection.

**Stop after this task.** If the token cannot be taken or is refused in the background, .3 does not start; the owner decides whether .4 and .5 go on with Moodle alone.

## .3 · Ed's announcements

1. **Status**: done 2026-12-27, signed off by the owner. What was tried by hand stands in the [progress record](../progress/2026-12-27-ud15-announcements.md); "Not checked" below is from before that try.
   - Looked at first, on the owner's account with their yes, reading only: a thread's text is XML of Ed's own kind, its times carry their zone, and pictures and files lie on one host. Ed gives the list in parts of at most 100, so it is read part by part.
   - Checked with made-up data: all of 6 except the last sentence. Also the page by day and night, in both languages, narrow, by keyboard and without a network; and the built extension in Edge and in Chrome, with both sites replaced by made-up ones on this computer: first sync, a picture from Ed's host, one read on Ed is read here after the next sync, a list suddenly empty removes nothing. That one marked unread on Ed is unread again was checked in the tests only. One change came after the try in the two browsers and was checked in the tests only: a course Ed no longer lists is not asked for any more, and what was read of it stays.
   - Not checked: the loaded extension with the real Ed, so also not "the same announcements as on Ed"; and whether Ed really gives the later parts of a long list as its own program asks for them. If it does not, Unidock says that Ed can't be read and removes nothing.
2. **Waits for**: .2, and the owner's look at it.
3. **Files**: new `src/core/announcements.ts`, `src/store/announcements.ts`, `src/pages/Announcements.tsx`, `src/pages/Cleaned.tsx`, with tests. Changed: `src/connectors/gate.ts`, `src/connectors/ed.ts` and its made-up answers, `src/core/jobs.ts`, `src/store/database.ts`, `src/store/ed.ts`, `src/sync/run.ts`, `src/pages/` (`App`, `SidePanel`, texts, styles), `wxt.config.ts`, `permissions.json`, `scripts/check_layers.py`, `package.json`, `package-lock.json`, `tests/screens/`.
4. **Change**:
   - First of all, look at how Ed writes a thread's text and its times (not proven, D-11).
   - Read the staff threads of this semester's units, keep the announcements, with text and read state.
   - The page Announcements: the list on the left, newest first, with unit, source and "Unread"; the opened one on the right, with "Open on Ed".
   - At the first sync, announcements more than 7 days old start as read, in Unidock only; newer ones as Ed has them (P-06). Opening one here never marks it read.
   - One component shows text from outside, cleaned with DOMPurify. A part it cannot show becomes a line with its name and "Opens on Ed"; pictures only from Ed's file host (D-13).
   - New package: `dompurify`, named in D-13.
5. **Done when**: for one unit, the owner finds the same staff announcements as on Ed and can read them in full. One marked read on Ed is read here after the next sync, and one marked unread there is unread again.
6. **Checked by**: tests: a question thread by staff is never saved; the first sync with one read and one unread of 3 days ago and one unread of 8 days ago; a list cut off or suddenly empty removes nothing; hostile text runs nothing. `check_layers.py` refuses a second component that shows outside text. By hand on one real unit.
7. **At the same time as another**: no. .4 fills the same page.

## .4 · Moodle's announcements

1. **Status**: done 2026-12-27, signed off by the owner. What was tried by hand stands in the [progress record](../progress/2026-12-27-ud15-announcements.md); "Not checked" below is from before that try.
   - **Decided by the owner on 2026-12-27** ("打开后再核对"): a forum is opened only when it is the one forum of its unit with the signs below and opening ticks nothing. It is read only when its page says that it is an announcement forum. Any other one is thrown away unread, nothing of it is saved, and it is never opened again. So "no request to any other forum" in 6 now allows one such opening of a wrongly recognised forum.
   - Checked with made-up data: all of 6 except the last sentence. Also a forum of another kind that has every sign (opened once, nothing kept), a sync the browser stops in the middle of the texts, a completed unit, another account, and the page with Moodle's pictures and files. The built extension was tried in Edge and in Chrome with a made-up Moodle on this computer: first sync, a picture that needs the sign-in, one opened on Moodle is read here after the next sync, and an altered page brings the line on top while the deadlines stay.
   - **Found by the owner's first try (2026-12-27)**: a unit's announcements "could not be read". Moodle leaves `data-forumid` empty in every row of the list; the reader wanted the forum's number there, which was known from Moodle's source only. So no forum with an announcement in it could be read. Now an empty one is accepted and another number still is not. With the owner's yes the corrected reader was run on that unit's real pages, reading only: the forum, its list and every text asked for (only of posts already read) are understood.
   - Not checked: the loaded extension with the real Moodle, so also not "the same announcements as on Moodle" nor the unread state before and after.
   - How "read" is taken over (D-10): Moodle's age limit is a number of whole days. A post still unread there at 2 days and 5 hours proves a limit of 3 days or more, so "read" is believed for posts younger than 3 days. What one unit proves holds for all. An older one that Moodle calls read stays unread here.
   - Looked at first, on the owner's account with their yes, reading only, and compared with Moodle's public source (4.5). No forum was opened that was not surely the announcement forum. Texts were asked for only where the post was already read.
   - **Can the announcement forum be told without opening another one?** Only in part. `/mod/forum/index.php?id={unit}` lists the forums and opens none. Its table "General forums" holds the announcement forum, and also every other forum of the unit's first section. So a forum in that table that stands in a later section is surely the announcement forum (or a "social" one). One in the first section, the usual place, is not sure. It has one more sign, that nobody can end the subscription to it, but a teacher can set that for any forum. Moodle's block "Latest announcements" names it surely, but few units show the block.
   - The forum's own page says it for certain: its body has the class `forumtype-news`. That is known only after opening it.
   - Every unit looked at that lists its forums had exactly one forum with both signs. Where it could be checked it was the announcement forum.
   - A forum whose entry in the unit's contents has no `completionstate` is not tracked, so opening it ticks nothing. The announcement forums seen had none. One that has it may tick when viewed, so it stays closed.
   - The list: rows `tr[data-discussionid]`, with the class `hasunread` when unread (from the source, not seen); times as Unix seconds in `data-timestamp`; pinned ones can stand first; long lists have more pages. Opening the list marks nothing read in a forum of this type (source).
   - The text: `mod_forum_get_discussion_posts` gives HTML, `unread`, times and attachments. Pictures and links in it lead to Moodle or elsewhere.
   - Some units list no forum on that page and show a notice instead, although the unit's contents name one. The notice was only searched for a few words, so its meaning (probably that access has ended) is a guess.
2. **Waits for**: .3.
3. **Files**: new `src/connectors/moodle-announcements.ts`, with tests. Changed: `src/connectors/gate.ts`, `src/connectors/moodle.ts`, `src/connectors/moodle.fixture.ts`, `src/core/announcements.ts`, `src/core/jobs.ts`, `src/store/announcements.ts`, `src/store/moodle.ts`, `src/sync/run.ts`, `src/pages/` (`Announcements`, `Banners`, `Cleaned`, texts), `wxt.config.ts`, `permissions.json`, `tests/screens/`.
4. **Change**:
   - First of all, look on the owner's account, reading only, at how a unit's announcement forum can be told from its other forums without opening those. If it cannot, stop and ask.
   - Read the list from that forum's page and the text with the call that marks nothing read (E7). A text is read again only when it is new or its line changed.
   - A forum that Moodle ticks when viewed is not opened: its name and a link stand on the page (P-14, P-15 rule 4).
   - "Read" is taken over from Moodle only as D-10 describes, because Moodle also counts old posts as read.
   - "Moodle announcements can't be read right now", while deadlines go on (S-05).
5. **Done when**: for one unit, the owner finds the same announcements as in Moodle's announcement forum, and reading them in Unidock leaves them unread on Moodle. One opened on Moodle is read here after the next sync.
6. **Checked by**: tests: a page that is normal, empty, altered or signed out; no request to any other forum, nor to a forum page with completion by viewing; an old post Moodle calls read stays unread; an unread one stays unread past 7 days. By hand on one real unit, unread state compared before and after.
7. **At the same time as another**: no. .5 finishes the same page.

## .5 · The page as designed

1. **Status**: done 2026-12-27, signed off by the owner. What was tried by hand stands in the [progress record](../progress/2026-12-27-ud15-announcements.md); "Not checked" below is from before that try.
   - Checked with made-up data: every state of 4 in the screen tests, by day and night, in both languages, by keyboard and with axe; the number with each site signed out, old, never opened or partly read. The built extension was tried in Edge and in Chrome with a made-up Moodle and Ed on this computer: "?" before Ed was opened, then unread plus due soon, one less after an announcement was opened on Moodle, and "?" again when Moodle's page was altered.
   - Compared with the mock from pictures of both, by day and by night. Different, apart from the two buttons: the side panel has only what works so far, and the line "Posted" also gives the date.
   - Not checked: the owner's look beside the mock, half a day of normal use, and the number on the owner's real account.
2. **Waits for**: .4.
3. **Files**: `src/pages/` (`Announcements`, `App`, `SidePanel`, texts, styles), `src/core/announcements.ts`, `src/core/schedule.ts`, `src/entrypoints/background.ts`, `wxt.config.ts` (its description), `tests/screens/`, `docs/agents/validation.md`, `README.md`, `README.zh-CN.md`.
4. **Change**:
   - Filters by unit, source and unread; days as headings; the number of unread ones (S-05). Without "Mark read" and "Mark all read".
   - The states: loading, one site still loading, "No announcements yet", "No announcements here", "Nothing unread here", offline, items that could not be read (G-09).
   - The icon adds unread announcements to what is due soon, and "?" follows both sites (D-08).
   - Both READMEs say what works now.
5. **Done when**: the owner puts the page beside the mock and it matches, by day and by night, apart from the two buttons. The number on the icon equals what is unread plus what is due in the next 7 days.
6. **Checked by**: screen tests in Edge for each state above, light and dark, both languages, by keyboard, with axe; tests of the number with each site signed out or old. By hand: half a day of normal use.
7. **At the same time as another**: no. It is the last.

## Not in this plan

| Left out | Why now | Comes |
|---|---|---|
| "Mark read", "Mark all read" | sending was never tried (D-10) | with the marks, after the test |
| Ed lessons and their due dates | they belong to the material | the plan for the unit page |
| Signing in again by itself (P-10 rule 2), for Moodle and Ed | the message to sign in is enough while the owner is the only user | with Today |
| Correcting a unit match (A-10), opening a unit, "Sync now" for a completed one | they stand on the unit page (S-06) | the plan for the unit page |
| Settings: language, time zone | nothing here needs them | with Today |
| A dropped unit leaves with one notice (G-11); deleting another account's data (G-08); problem report (P-22); "Moodle's calendar hides some events" (D-11) | needed before others use Unidock, not for announcements | before anyone else uses it |

**Later plans**, one line each. None may run beside this one, since all change the same pages; only the test of the marks may, because it writes no code in `src/`.

| Result | Waits for |
|---|---|
| Today is the first page; Settings has language and time zone; Moodle and Ed are renewed by themselves | this plan |
| A unit can be opened and its material read, Ed lessons with their dates included | this plan |
| Done and read marks go to Moodle and Ed | the test of the marks |
| Grades with the course total (P-23) | the unit page; a read-only look at percentages in more units |
| Videos, search, Student support | the unit page |
| Ready for others: first pages, account change, full disk, problem report | the plans above; a release also needs the written answers from Monash and Ed |

## What could go wrong

| Risk | Seen in | Then |
|---|---|---|
| Ed's token cannot be taken, or is refused in the background | .2 | stop; the owner decides whether Moodle goes on alone |
| Ed answers "too many requests" | .2, .3 | Ed's part ends until the next sync; fewer requests, longer pauses |
| Moodle's announcement forum cannot be told from the others | .4, first step | stop and ask; no forum is opened by guess |
| The semester is over, so there may be no new announcement | .3, .4 | compare old ones; a new one is checked when the next semester starts |
| A task turns out too large for one commit | any | it is split here, and the new part gets the next number |

## Found on the way

- .5: D-08 shows "?" on the icon while a site is signed out. So a student who never opens Ed sees "?" all the time, never a number. This follows the text; whether it is wanted is a question for a new version.
- .5: the mock has no announcements older than last week. Older ones stand under their month.
- .5: the unit menu of Announcements repeats a few lines of the one in `src/pages/Deadlines.tsx`, which .5 does not name.
- .5: the menu now has Deadlines before Announcements, and the title of Manage units is as large as that of Announcements, both as in the mock.
- .4, .5: the screen tests have one test for each look of a state. With all four in one, one ran out of time while another project's tests used the computer.
- .4: a unit whose announcement forum is not sure, or is ticked when viewed, stands on the page as "Only on Moodle" with a link.
- .4: one failure showed two lines on Announcements, S-05's for all of Moodle and G-09's with the units. Now that page has only the one that names the units, with the time of what is shown; the other pages keep S-05's.
- .4: found by the owner's try: emoji that a teacher pastes come as pictures without a usable address, and each one became a line "Opens on Moodle". A picture that cannot be shown and whose other text is only emoji is now that emoji. Other pictures keep their line (P-14, D-13).
- .4: replies in the announcement forum are not read. A line says that there is something that cannot be shown.
- .1: Overdue work on a Moodle page without a unit code cannot be moved away, as P-03 says. Only units stand on Manage units.
- .1: when every unit left in "This semester" disappears from Moodle at once, a sync says for one day that Moodle can't be read, then believes it (P-21). This can happen when the last such unit is dropped and there is no Moodle page without a unit code.
- .2: `src/store/units.ts` still says that it is the only place that writes a move. Since .2 the move of a unit on Ed is written in `src/store/ed.ts`, also only on a press. The file is not named by .2, so its comment waits.
- .2: a Moodle course whose name does not say its semester matches no Ed course, and then both are listed. None was seen.
- .2: before a new Ed account is taken as the owner of the saved data, Moodle is asked once who is signed in, so that a second person's Ed is not joined to the first one's Moodle (P-17).
- .1, .2: both READMEs said that one page works so far. Brought up to date in .5.
- .3: the address of Ed's file host stands in `src/core/announcements.ts`. D-17 wants addresses in `src/university/monash.ts`, which .3 does not name.
- .3: the page opens a second connection to the database for the announcements, because `entrypoints/app/main.tsx`, which hands out the first, is not named by .3.
- .3: a unit on Ed that is moved back to "This semester" gets its announcements with the next read of Ed (page opened again, "Sync now" or the half-hour sync), not at once. That needs `entrypoints/background.ts`.
- .3: a press on "Sync now" while Ed is being read joins that read, as with Moodle. What changed on Ed in those seconds comes with the next one.
- .3, .5: the closed and open letter of S-05 needed `src/pages/drawings.ts`, which neither task names. Added after .5 with the owner's yes (2026-12-27: "补上"), the drawings taken over from the mock.
- .1: the version in `package.json` stays 0.5.0, because no task names that file.

## To discuss later with the owner

Put off by the owner on 2026-12-27, together with the wider question of how to make what Unidock reads more accurate. Nothing of it is built, and no task waits for it.

- Settled on 2026-12-29 as P-26 and D-20; to be built by [plan 3](2026-12-29-marks-and-done.md) (UD-17).
- **Graded work can stand under Overdue.** Seen by the owner: SCORM packages with a mark on Moodle's grade page are listed as overdue. Assignments and quizzes have lists with a state or a mark; for every other kind Unidock knows only Moodle's own tick (P-15), and Moodle gave none. Whether the teacher keeps no completion there, or a condition is not met, was not looked at.
  - Proposed: read each unit's grade page and count a mark above 0 as done, without keeping the mark. 0 and "-" stay open, because missing work can be given 0 automatically.
  - Not solved by it: activities without a mark, such as a group selection or a forum.
  - Needs: a new version of P-15 with its hard gates, one more page per unit and sync (D-08), and a task of its own.
