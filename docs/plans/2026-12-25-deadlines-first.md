# Development plan 1: deadlines first

- State: approved by the owner 2026-12-25 ("批准计划", UD-13). Building started 2026-12-26 as UD-14.
- Goal: the owner opens Unidock and sees every assignment and quiz deadline from their own Moodle, kept up to date by itself, and never an empty list that only means "not read".
- Builds on: [product v4](../product/2026-12-25-product-v4.md) (P-14 row 1, P-16, P-20, P-21), [experience spec v4](../product/exp-spec/2026-12-25-v4-screens.md) (S-04), [architecture v1](../architecture/2026-12-25-architecture-v1.md) (D-02 to D-08, D-11, D-17, D-18), the [mock of all screens](../product/design-explorations/2026-12-25-all-screens-mock.html).
- Why deadlines first: product v4 (Order) puts P-16, P-20 and P-21, which protect against missed deadlines, in the first usable version.

## The five tasks

In this order, one after another. After each, something new works in the owner's own browser.

| | Task | What can be seen when it is done | Waits for | Status |
|---|---|---|---|---|
| .1 | Scaffold the extension | the Unidock icon opens a page in Chrome and Edge; one check command is green | approval of this plan | done; owner 2026-12-26: ".1 通过，开始" |
| .2 | Read Moodle's calendar | "Sync now" fills a plain list with the owner's own real dates | .1 | done; owner 2026-12-26: "都对，开始 .3" |
| .3 | Nothing missing, nothing wrong | every assignment and quiz is there; handed-in work is under done; a doubtful date says "Check the date on Moodle" | .2 | done; owner 2026-12-26: ".3 通过，开始 .4" |
| .4 | Sync by itself, checked | the list is current without a press, and says so when Moodle could not be read | .3 | done; owner 2026-12-27: "通过倒是通过", to the question whether .4 and .5 pass |
| .5 | The Deadlines page as designed | the page matches the mock, light and dark, and works by keyboard | .4 | done; owner 2026-12-27: "通过倒是通过", to the question whether .4 and .5 pass |

**Why this order**: the riskiest first. Whether Unidock reads the owner's Moodle completely and correctly decides whether it is worth anything, so real dates come right after the scaffold. How the page looks comes last, because the design is settled and nothing waits for it. Until .5 the page is plain.

**Why each task goes from page to data**: a whole page with invented content, or all readers without a page, would show only at the end whether the parts fit. Each task builds only the tables, readers and screen parts it needs itself.

## How the work runs

- **One ID, one branch, one worktree, one session.** The ID `UD-NN` is claimed with `scripts/task_id.py` when building starts, not before, and written here. The tasks are `UD-NN.1` to `UD-NN.5`. The numbers stay: a dropped task keeps its number, a new one gets the next.
- **One commit per task**, message `UD-NN.1: …`, made when its checks pass. The same commit updates its Status here. A correction the owner asks for is a further commit with the same number. So one task can be reverted without rewriting history; the later ones that use it are named first.
- **Stop after each task.** The owner looks at the result, then the next one starts. Merging into `main` stays the owner's word.
- **None at the same time.** Each uses the code of the one before and changes the same folders.
- **Files**: a task changes the files it names. Anything else found on the way goes under "Found on the way", not into the task.
- **Checks**: `python3 scripts/check.py` must be green after every task, in addition to what the task names.

## Rules for all five

- **Nothing is sent to Moodle or Ed.** No done or read mark, and no button that looks like one. Every request only reads.
- Real data is read only in the owner's browser and stays there: until .4 only on the owner's press, from .4 also by the 30-minute sync. Automated tests use made-up data only and never reach a real site.
- Each task writes the made-up data its own tests need, before its code.
- Each task asks for only the permissions it needs; the permission list in the repository grows with it.
- The screen shows only what works. A source, menu entry or button appears with the task that makes it work.
- All text is in English and 简体中文 from the first text on (D-04).
- Nothing is published. The build stays on the owner's computer.

## .1 · Scaffold the extension

1. **Now**: done (UD-14.1), passed by the owner on 2026-12-26. The owner did not say whether the browser restart was tried by hand; a test program cannot show it. By the test program, in Chrome and Edge with new empty profiles: the folder loads, the icon opens the page, and the database is still there after a browser restart and after the folder was replaced and reloaded.
2. **Waits for**: approval of this plan.
3. **Files**: new `package.json`, `package-lock.json`, `wxt.config.ts`, `tsconfig.json`, `biome.json`, the permission list, and `src/` with a first page, the background program and an empty database. Changed: `scripts/check.py`, `scripts/check_repo_hygiene.py`, `.gitignore`, `docs/agents/validation.md`, `docs/agents/project-profile.md`.
4. **Change**:
   - First of all, try whether WXT 0.21 builds with TypeScript 7 (not proven, D-03). If not, use TypeScript 6 and record it.
   - A page that opens from the icon, with Unidock's own icon and name; a background program that starts; an empty Dexie database, with the permission `unlimitedStorage` (D-05).
   - The fixed `key` in the manifest, so that the ID and the saved data survive updates (D-02). Its private half stays out of the repository.
   - The rule about which folder may use which (D-17) becomes a check.
   - `.gitignore` gets WXT's output folders; the hygiene check also reads `.tsx` files, which it skips today.
5. **Done when**: the owner loads the built folder in Chrome and in Edge, presses the icon and sees the page. It is still there after a browser restart, and after the folder is replaced and reloaded (both open in D-02).
6. **Checked by**: `python3 scripts/check.py`, which from now on also runs form (Biome), types (TypeScript), small tests (Vitest), the permission list and the build. By hand: loading, restart, replacing the folder.
7. **At the same time as another**: no. Everything stands on it.

Installs the packages named in D-03 to D-18 into the project folder, nothing globally.

## .2 · Read Moodle's calendar

1. **Now**: done (UD-14.2), passed by the owner on 2026-12-26 on their own Moodle: the number for the month they compared matches Moodle's calendar, and signing out keeps the list. By the test program, in Chrome and Edge against a made-up Moodle on this computer: the list fills, and signed out, suddenly empty and another account behave as below.
2. **Waits for**: .1.
3. **Files**: `src/connectors/` (the gate, Moodle's account, units, calendar), `src/core/` (the commands from page to background, the date type), `src/store/` (units, items, dates found), `src/sync/` (one run, started by a press), `src/pages/` (a plain list, "Sync now", the text tables), `src/university/` (Monash's addresses, unit code form), the permission list (`learning.monash.edu`), made-up answers for the tests.
4. **Change**:
   - The gate: the one place that makes requests, with a list of allowed addresses. It refuses everything else.
   - Three reads: which account is signed in, its units, and the calendar's month view, never the timeline (D-11).
   - Every answer is checked for its shape. The result is records, or one of "signed out", "not allowed", "changed".
   - The data belongs to the account it came from. If another account is signed in, nothing is saved or mixed, and the page says why.
   - A plain list in date order: unit, name, date, time and the name of the zone, here the computer's. Below it the last updated time.
5. **Done when**: the owner presses "Sync now" and sees their own deadlines from Moodle. For the same months, their number equals what the owner counts in Moodle's calendar. Signed out of Moodle, the page says so and keeps the list it had.
6. **Checked by**: tests of the gate and the readers on made-up answers: normal, empty, altered, signed out, another account. By hand on the owner's account, reading only; only the result is recorded, no names, titles or counts.
7. **At the same time as another**: no. .3 extends its readers and its list.

Known until .3: handed-in work stands in the list like the rest, because the calendar does not say it was submitted.

## .3 · Nothing missing, nothing wrong

1. **Now**: done (UD-14.3), passed by the owner on 2026-12-26 (".3 通过，开始 .4"). The readers, the rule and the saving were run once on the owner's account, reading only and keeping the result in memory: every assignment and quiz in Moodle's lists was there with the same date and name, and what the lists call submitted was under done. By the test program, in Chrome and Edge against a made-up Moodle: the lists fill, a disagreement is shown, a changed page is reported, and data of the version before is kept.
2. **Waits for**: .2.
3. **Files**: `src/connectors/` (assignment list, quiz list, completion, the account's time zone), `src/core/` (the deadline rule), `src/store/`, `src/sync/`, `src/pages/` (the list and a done list), made-up Moodle pages for the tests.
4. **Change**:
   - First of all, look on the owner's account, reading only, whether the lists say "submitted". If they do not, the assignment's own page is read, except where Moodle ticks it on viewing.
   - Read each unit's assignment list and quiz list, and which items Moodle counts as done. These open no single activity, so nothing is ticked as viewed.
   - The rule that works out a deadline from all dates found (D-11): the student's own date wins; if two sources disagree, both are shown and the earlier counts.
   - Every assignment and quiz ends in one of three groups: dated, no date set, date could not be read. One whose date could not be read, or whose two dates disagree, stands above the others with "Check the date on Moodle".
   - Read the time zone from the account's settings page and keep nothing else from it (P-12). Dates now follow that zone; if the computer's differs, each time names its zone (P-16).
5. **Done when**: for one real unit, every assignment and quiz the owner sees on Moodle is in Unidock with the same date and status, and what was handed in is in the done list.
6. **Checked by**: small tests for every date case, both sides of a daylight-saving change included; reader tests on made-up pages: normal, empty, altered, signed out, own date earlier than the general one, missing from one source. By hand for one real unit.
7. **At the same time as another**: no. .4 checks what it reads.

## .4 · Sync by itself, checked

1. **Now**: done (UD-14.4), passed by the owner on 2026-12-27; what they tried by hand they did not say. By the test program, in Chrome and Edge against a made-up Moodle: an alarm syncs with no Unidock page open; a background program that is stopped in the middle goes on by itself within about a minute and repeats only the requests that were under way; signed out, the icon shows "?" and the saved deadlines stay; coming back to the page after signing in syncs without a press; offline, the page says so and its links and button are off. The half hour itself was not waited for: the test rang the alarm early.
2. **Waits for**: .3.
3. **Files**: `src/sync/` (job list, alarm, check), `src/core/` (the check's rules), `src/store/` (jobs, a result per item), `src/pages/` (messages), the icon's badge, the permission list (`alarms`).
4. **Change**:
   - Sync on opening and every 30 minutes, as small saved jobs that go on after the browser stops the background program (D-08).
   - The check after each sync (P-21): what is missing is fetched once more; each item gets one result.
   - Messages for signed out (G-02), Moodle can't be read (G-03), offline (G-04), updating (G-05) and items that could not be read (G-09).
   - The badge counts what is due soon, and shows "?" when that is not known.
5. **Done when**: with no Moodle tab and no Unidock page open, the last updated time moves on by itself. After signing out of Moodle, the icon shows "?" and the page asks to sign in while the saved deadlines stay.
6. **Checked by**: tests with a set clock: stopped half way, a list cut off, a list suddenly empty, one item blocked. None of them may remove a saved deadline. By hand: half a day in Chrome, then the same read once in Edge, which was never tried (D-06).
7. **At the same time as another**: no. .5 changes the same page.

## .5 · The Deadlines page as designed

1. **Now**: done (UD-14.5), passed by the owner on 2026-12-27. The owner asked for it before trying .4 (2026-12-26: "这个等下再来试，你先继续往下做"). The screen tests pass in Edge, and by the test program the built extension works in Chrome and Edge against a made-up Moodle.
2. **Waits for**: .4.
3. **Files**: `src/pages/` (side panel, Deadlines, styles, fonts, text tables), `src/core/` (sorting into boxes), made-up units, screen tests, `scripts/check.py`, `docs/agents/validation.md`.
4. **Change**:
   - S-04 as drawn: Next, Overdue, This week, Next week, Later, the done list and the unit filter. Without the Exams box, because exam dates cannot be read yet.
   - Its states: loading, empty, everything handed in, doubtful date, changed date, a page without a unit code, and the messages of .4 in their final form.
   - By day and by night, everything by keyboard.
   - When the zones differ, an opened deadline shows both clocks (P-16 rule 2).
5. **Done when**: the owner puts the page beside the mock and they match, by day and by night, with their own data. An empty list shows the last updated time and claims nothing.
6. **Checked by**: screen tests in the installed Edge on made-up units for each state above, light and dark, both languages, by keyboard, and with axe for contrast; the owner's look beside the mock.
7. **At the same time as another**: no. It is the last.

## Not in this plan

| Left out | Why now | Comes |
|---|---|---|
| Today | three of its four parts (announcements, grades, new material) would be empty; Deadlines is complete with deadlines alone | next plan |
| Ed | in the units read in probe E5 no Ed lesson had a due date, so nothing could be seen or checked; Ed matters first for announcements | next plan, with announcements |
| Sorting units into "This semester" and "Completed" | until then old units count as current, so old work never handed in can stand under Overdue | next plan |
| Choosing a time zone, Settings | the default, "Same as Moodle", is built | next plan |
| Renewing the Moodle sign-in by itself (P-10 rule 2) | the message to sign in is enough while the owner is the only user | next plan |
| Done and read marks | sending was never tried and needs the owner's yes each time | after their own test (D-10) |
| Exams | not readable until probe E6 passes | open |
| A release | needs the written answers from Monash and Ed | open |

## What could go wrong

| Risk | Seen in | Then |
|---|---|---|
| WXT does not work with TypeScript 7 | .1, first step | TypeScript 6 (D-03) |
| The real extension cannot read Moodle as the test extension did | .2 | stop and tell the owner; .3 to .5 do not start |
| The semester is over, so the owner's Moodle may have nothing due | .2, .3 | compare past items; a coming deadline is checked when the next semester starts |
| Moodle's pages differ between units | .3 | that part says it could not be read; the calendar still shows its dates |
| A task turns out too large for one commit | any | it is split here, and the new part gets the next number |

## Found on the way

- .1: WXT 0.21.5 builds with TypeScript 7.1.2 and its type check passes; TypeScript 6 is not needed (D-03).
- .1: an extension loaded by a test program is not kept by the browser over a restart, so a test cannot show whether Unidock is still there. The owner sees it by hand.
- .1: the permission list is compared after the build, not before it as D-18 orders them, because it reads the manifest that was built.
- .1: both languages are in the program, but no task has the switch between them: Settings is in the next plan. Until then the page is in English.
- .1: the private half of the extension's key is on the owner's computer, outside the repository. Loading by hand does not need it.
- .1: both READMEs still say "There is no app code yet". They are not among the files of .1; the owner decides when they change.
- .2: "Sync now" reads the calendar from 5 months back to 6 months ahead, and the page names these months. A deadline further away is not in the list yet.
- .2: a calendar event of an activity counts as a deadline unless it is an opening time, a marking date for teachers or a reminder. Events without an activity (outage notices, class events, own notes) are left out.
- .2: a deadline that leaves the calendar stays with "No longer in Moodle's calendar". If its activity has another date that is still listed, it was moved and only the new date shows.
- .2: Monash has two Moodles. The owner signed in to the older one, `lms.monash.edu`, and Unidock, which reads `learning.monash.edu`, only said "Sign in to Moodle". The page now links to the right one and names both.
- .2: with another account signed in, saved data is hidden until the first account is back. The choice to delete it (G-08) is in no task of this plan.

- .3: Moodle's assignment list says "Submitted for grading", "Draft" or "No submission", so no assignment is opened. In units that are over the column is blank, and only Moodle's own tick tells what was done.
- .3: the account's time zone stands in every Moodle page, the start page included, which Unidock reads anyway. So the settings page that D-06 names is not opened, and the zone is known at every sync instead of once a day.
- .3: the contents of a unit (`core_courseformat_get_state`) name every assignment and quiz. A list is compared with them, so a missing line or a list cut off is noticed. Quizzes that are named but not open to the student yet stand under "No date set" with the reason.
- .3: owner, 2026-12-26 ("可以，继续"): Moodle's "should be completed" dates are shown too, as "Suggested completion dates", apart from deadlines and never late.
- .3: page text is understood in Moodle's English only. With Moodle in another language every date counts as "could not be read" and says so.
- .3: Moodle can count an assignment as done although nothing was submitted, for example when opening it is enough. By P-15 it goes under done; its line says that no submission is shown. Keeping it with the open ones until its date was proposed; the owner kept it as it is (2026-12-26: "保持现状").
- .3: if Moodle's calendar is filtered, assignments and quizzes still come from the lists, but other kinds (SCORM, forum, group selection) are missing without a word. The message for it (D-11, S-09) is in no task of this plan.
- .3: cheerio 1.2.0, the parser of D-07, has open security notices in the packages it uses (`domutils`, `css-what`, `parse5`), and there is no newer cheerio. They are about pages nested so deeply that reading them is slow or fails. Unidock gives it only Moodle's own list pages, uses fixed selectors and counts a failure as "could not be read". Look again at each update.

- .4: what a sync finds becomes visible when all of it is there, in one step, not piece by piece as D-08 says. A half-read sync would show deadlines as gone or doubtful that are not. Showing parts early matters for the first sync with Ed and material, in a later plan (S-02).
- .4: the result of the check for each assignment and quiz (read, unreadable, gone) is worked out from what is saved, not saved a second time. The other three results of P-21 belong to material, which is not read yet.
- .4: "due soon" on the icon means open and due in the next 7 days, as on Today (S-03). Overdue work is not counted, because units cannot be sorted into "Completed" yet and old work would drown the number.
- .4: the icon shows "?" also when a unit could not be read in full or an open item has no readable date.
- .4: opening Unidock, or coming back to its page, does not read again what was read less than 5 minutes ago. "Sync now" always reads.
- .4: a calendar or unit list that is suddenly empty counts as a failed read for 24 hours; if it is still empty then, it is believed. Before this, a calendar that really became empty would have failed for ever.
- .4: Moodle's "too many requests" ends the sync at once; three requests in a row without an answer do too. The growing wait after other errors that D-08 names is not built: a failed request is tried only once more in a sync, after all others, and then at the next sync.
- .4: signing in to Moodle again by itself (P-10 rule 2) stays in the next plan, so after Moodle has signed the student out the icon shows "?" until they sign in.

- .5: work that is handed in stands in its week with a tick until its date, as S-04 says, and then under done. In .3 it went under done at once.
- .5: Overdue shows the latest first, and four before "Show more": units cannot be sorted into "Completed" yet, so old work would push the recent one away.
- .5: "without a date" and "with a suggested completion date" are not in the mock. They stand as folded lists above the done list.
- .5: the side panel shows Moodle, "Sync now" and Deadlines only. "Report a problem" (A-17), the buttons that switch the time zone and the choice to delete another account's data (G-08) are in no task of this plan, so they are not shown.
- .5: which months of the calendar were read now stands in the card behind the Moodle icon.
- .5: a deadline that moved says for 7 days which date it had. It is noted by comparing what was saved before and after a sync, and only where both dates are certain.
- .5: Inter comes with the extension (D-04). The mock names it too, but shows Segoe UI on a computer without Inter, so the letters differ slightly from the mock there.
- .5: the screen tests show the page in a test page instead of in the loaded extension that D-18 names, because state, clock and language cannot be set there.

## What the approval also decided

1. The Deadlines page is built before Today.
2. [validation.md](../agents/validation.md) asked for the whole made-up set, for every screen, before the first feature. It now says instead: each task writes the cases it needs, before its code.
3. [planning.md](../agents/planning.md) allows numbered parts of one task: `UD-NN.1`, `UD-NN.2` and so on.
