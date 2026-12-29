# Development plan 4: Today, two settings, and signing in again by itself

- State: approved by the owner 2026-12-29 ("批准计划", UD-18). .2 to .5 are built; .1 was dropped on 2026-12-30 after E11. Finished: the owner signed it off 2026-12-30 ("UD-18 完成").
- The owner approved it under the name "plan 3". UD-17, planned in another session the same day, took that number first ("Plan 3: work with a mark leaves Overdue"). Only the number and what UD-17 settled were changed after the approval: the rows and lines that name UD-17.
- Goal: the owner opens Unidock on Today, reads it in the language and time zone they chose, and is asked to sign in to Moodle or Ed only when Monash or Ed really asks.
- Builds on: [product v4](../product/2026-12-25-product-v4.md) (P-03, P-06, P-07, P-10, P-13, P-16, P-17, P-18, P-20; H-02, H-03, H-05, H-06), [experience spec v4](../product/exp-spec/2026-12-25-v4-screens.md) (S-03, S-09, A-18, F-02, F-03, G-02 to G-05, G-09), [visual style v4](../product/design-decisions/2026-12-25-visual-style.md) (P-11, P-25), [architecture v1](../architecture/2026-12-25-architecture-v1.md) (D-04, D-05, D-08, D-09, D-10, D-11, D-17, D-18), the [mock of all screens](../product/design-explorations/2026-12-30-all-screens-mock.html).
- Follows [plan 1](2026-12-25-deadlines-first.md) and [plan 2](2026-12-27-announcements.md). Takes over from their "Not in this plan": Today; Settings with language and time zone; signing in again by itself. It overturns nothing there.
- Branch `claude/ud-18-today-settings-sign-in`, from commit `54877c5`, in its own worktree. The ID UD-18 covers this plan and its building.

## For the owner to decide

**Missing decisions**

| What | Who decides | What waits for it |
|---|---|---|
| May one read mark be tried on the owner's account (D-10)? Open since plan 2 | the owner | "Mark read" and "Mark all read" on Today. Nothing in this plan |

**Decided by the owner on 2026-12-29**

1. **Graded work comes first** ("要"), as its own task, and is merged before this plan is built. It is UD-17, decided as P-26 and D-20 and planned on the branch `claude/ud-17-marks-and-done`, and in `main` since 2026-12-29. Only .5 depends on it, because Today puts overdue work at the very top (S-03). But it changes files that .1 to .4 change too (`src/store/moodle.ts`, `src/store/database.ts`, `src/core/commands.ts`, `src/entrypoints/background.ts`, texts), so the two cannot run side by side.
2. **The end is the mock, complete; it is filled in step by step** ("可以，分步补齐"). "Not in this plan" says for each missing part when it comes.
   - **Today shows two panels until grades and material are read**: what is due, and unread announcements. "New grades" and "New materials" are left out, not shown empty: by S-03 an empty panel means that there is nothing new, and Unidock has not looked. Each comes with the plan that reads it.
   - **Settings shows two of its five parts**: Time zone, and Appearance with the language only. Theme, Sources, Your data and Help appear when they work (see Not in this plan).

**The approval also decides**

3. **"Opening Unidock" means loading its page**, not coming back to its tab. D-09 lets every opening try the sign-in again; otherwise a tab could flash up at each return.
4. **Signing out of Moodle by hand looks the same as a timeout.** While Monash's own sign-in is still valid, Unidock can therefore sign in to Moodle again after the owner pressed "Log out" there. D-09 names this only for a browser left alone.
5. **"Keep" in the time zone notice holds until the computer's zone or the chosen zone changes.** P-16 does not say how long.
6. **The places to choose** are the eight of the mock, plus the computer's own zone when it is not among them.
7. **On Today, the four latest overdue ones stand on top** and the others behind "Show more", as on Deadlines since UD-14.5. Replaced by P-29 on 2026-12-30: overdue work has its own box, oldest first.

## Experiment E11: does Moodle come back without input?

It comes before .1, needs no code, and is done by the owner by hand. No agent looks at the account.

- **Why first**: every result so far speaks against it. In E4 no live Monash sign-in was found while Moodle was still signed in; in E6 Monash asked for the email again on the same day. If Monash always asks, .1 would only make a tab flash up for nothing.
- **How**: after at least 4 hours with the browser closed or the computer asleep, open Unidock. If it says "Sign in to Moodle", press its button and look: does Moodle appear by itself, or does Monash ask for email, password or code? Three times: after two nights and after one break by day. Report only which of the two happened.
- **Does not count**: Unidock does not ask to sign in. Then Moodle was never signed out.
- **Stopped by the owner after one try of three**, on 2026-12-30: "不测三次了，就这一次就够了". Conclusion: [E11](../architecture/prototype/2026-12-30-moodle-sign-in-again.md).
  1. 2026-12-30, after midnight and before 01:20: Monash asked (owner: "B：Monash 要登录"). The last good read was on 2026-12-29 at 19:10, and the browser was closed from about 19:11, so the break was between four and a half and just over six hours, in the evening.
- **Beside the three**: on 2026-12-29 about 19:00 Monash asked for a sign-in (owner: "目前是B"). It does not count, because the last good read was at 18:08, about one hour before and not four.

| Result | Then |
|---|---|
| Moodle appears by itself at least once | .1 is built as D-09 says. Still open is only whether an *inactive* tab does the same; .1 shows it |
| Monash asks every time | .1 is dropped and keeps its number. The banner stays, as D-09 foresees. The owner decides on a new decision that replaces rule 2 of P-10 and the Moodle part of D-09. .2 to .5 stay as they are |

The second row holds: .1 is dropped. The owner replaced the rule on 2026-12-30: P-28 and D-21. They need no code: coming back to Unidock already starts a sync when the last one found Moodle signed out.

## The five tasks

| | Task | Priority | What can be seen when it is done | Waits for | Status |
|---|---|---|---|---|---|
| .1 | Moodle signs in again by itself | P0 | after a night, the deadlines update without a sign-in | UD-17; E11 | dropped 2026-12-30 |
| .2 | Ed connects and renews by itself | P0 | Ed is connected although its page was not opened | nothing any more: .1 is dropped | built |
| .3 | Settings, with the language | P1 | one press turns all of Unidock into 简体中文 and back | UD-17 | built |
| .4 | The time zone | P1 | every time follows the chosen place; the notice switches with one press | .3 | built |
| .5 | Today is the first page | P1 | the icon opens Today: what is due, and what is unread | UD-17; .4 | built |

**Why this order**: .1 is the riskiest, because nobody has seen Monash let it through, and a failure removes work and an approved rule. Nothing else rests on it, so a failure stops nothing. .3 comes before .4, which needs the page and the place where settings are saved. Today comes last, so that it is built once with the right zone.

## How it runs

- One ID, one branch, one worktree, one session. The tasks are `UD-18.1` to `UD-18.5`, one commit each, message `UD-18.1: …`. The same commit updates Status here and says what was checked and what was not.
- Before .1: take `main`, with UD-17 in it, into the branch; run `npm ci`; compare the file lists below with the code, because UD-17 will have changed some of them. If UD-17 is not in `main` yet, stop.
- One task at a time, in order. A task changes only the files it names; anything else goes under "Found on the way".
- `python3 scripts/check.py` is green after every task. If a check fails: read the first error, change something, run again. The same error after three fixes: stop and tell the owner.
- The extension is loaded from one folder only, because its ID is fixed: the worktree's `output/chrome-mv3`, in place of the one from `main`.
- The session goes on from task to task and stops after .5. The owner's night with .1 may fall into any later task.
- After .5: take `main` in again, run the checks, go through every "Done when" with evidence, and report Checked and Not checked. No merge and no push before the owner says the task is done.

**Rules for all five**

- Nothing is sent to Moodle or Ed, and no button for a mark is added. "Mark done" from UD-17 (P-26 rule 5) is kept in Unidock only and stays on the card of a deadline.
- Unidock gets no access to Monash's sign-in page and never sees a password or code (H-05). No new permission: opening a tab needs none, and Unidock sees the address of a tab only on Moodle and Ed (D-09).
- What was not read is never shown as nothing there (H-03).
- Made-up data in all tests, written before the code. A look at the owner's real account needs their yes each time, reading only; no names, titles, marks, codes or tokens are recorded.
- All text in English and 简体中文, everything by keyboard, nothing underlined (P-25).
- A test counts only if it fails when the code is broken on purpose.

## .1 · Moodle signs in again by itself

1. **Status**: dropped on 2026-12-30, because Monash asked in E11. The rest stands as it was planned; nothing of it was built.
2. **Waits for**: UD-17 merged into `main`, and E11 with "appears by itself".
3. **Files**: new `src/sync/renew.ts` with tests. Changed: `src/sync/run.ts` (it notes "signed out" during the sync), `src/core/schedule.ts`, `src/core/commands.ts`, both with tests, `src/store/database.ts`, `src/store/moodle.ts`, `src/entrypoints/background.ts`, `src/pages/App.tsx`, `permissions.json` (its reasons only), `tests/screens/`.
4. **Change** (P-10 rule 2, D-09, F-03):
   - When a sync finds Moodle signed out, Moodle's address opens in an inactive tab, also with no Unidock page open. Only the next data call that returns the account counts as success; then the sync goes on.
   - Limits: at most once in 4 hours, only with a normal browser window open, never in front. After a failure not again until Moodle answers as signed in or the owner opens Unidock. The limits are saved, because the browser stops the background program.
   - The tab closes after success, after a second load that failed, or after 20 seconds. One the owner has clicked on stays.
   - The banner and "?" come only after the try has failed.
   - Opening tabs stands behind one function, with a pretend tab for tests.
5. **Done when**: after a night, Unidock's "updated" time moves on and no banner asks, although Moodle had signed the owner out. When Monash does ask, the tab is gone after 20 seconds at most, the banner is there, and no second tab comes by itself.
6. **Checked by**: tests with a pretend tab and a set clock: arrives, does not arrive, arrives but the call fails, was clicked on, no window open, background program stopped in between, a second try within 4 hours, another account after the sign-in. The built extension in Edge and Chrome against a made-up Moodle. By hand: one night, by the owner.
7. **At the same time as another**: no. .2 uses its tab function.

## .2 · Ed connects and renews by itself

1. **Status**: built 2026-12-30.
   - The look before it, with the owner's yes ("可以看") and at the two times only: before Ed's page ran, the sign-in had 1.6 days left; one second after Ed was opened, 14 days. So opening Ed renews it, and both parts are built.
   - Checked with made-up data: all of 6 except its last two sentences. The tests were also run against fifteen faults made on purpose. They missed one, a line that turned out to be needless and is gone.
   - Checked in the built extension, in a separate Edge with a made-up Ed on this computer: newly loaded it connects while Unidock stays in front; with 1 day left it is renewed; signed out, the tab is gone after 20 seconds, only then the page asks, and looking at the page again opens none; a tab the owner clicked on stays; when the browser stops the program meanwhile, the tab is closed later all the same.
   - Not checked: the owner's own browser, Chrome, and whether the real Ed also renews in a tab behind. In the look its tab was in view.
2. **Waits for**: .1. If .1 was dropped, .2 builds the tab function and its limits itself, with the files of .1.
3. **Files**: `src/sync/renew.ts`, `src/connectors/ed.ts`, both with tests, `src/sync/run.ts`, `src/store/database.ts`, `src/store/ed.ts`, `src/entrypoints/background.ts`, `permissions.json` (its reasons only), `tests/screens/`.
4. **Change** (P-10, D-09):
   - First of all, with the owner's yes: does opening Ed give its sign-in a later end? Only the two end times are compared; E4 only inferred it. If not, the renewal before the end is left out and the rest stays.
   - When Ed's sign-in is missing or has less than 2 days left, Ed opens once in an inactive tab, under the limits of .1. The small script on Ed's page hands over the sign-in, as today.
   - Ed's limits are its own: at most once in 4 hours, only with a normal window open, never in front, closed after 20 seconds, no new try after a failure. Opening Unidock lifts them; coming back to its tab does not (decision 3).
5. **Done when**: in a browser profile signed in to Ed, where Unidock is newly loaded, opening Unidock connects Ed without the owner opening it. Signed out of Ed, a tab comes once, then the page asks as it does today.
6. **Checked by**: tests: no sign-in, one with 1 day and one with 3 days left, an unreadable end time, signed out, another Ed account, Moodle failing at the same time; the sign-in appears in no message or error text. By hand: the first case above. Not checkable within the plan: the renewal after 12 real days.
7. **At the same time as another**: no. It changes the same background program.

## .3 · Settings, with the language

1. **Status**: built 2026-12-29.
   - Checked with made-up data: all of 6 except its last sentence. The tests were also run against ten faults made on purpose, and failed for each.
   - Checked in the built extension, in a separate Edge without any way to a real site: one press changes the page, another open Unidock tab and the words on the icon; after a browser restart the first heading is Chinese already.
   - Not checked: the owner's own browser, Chrome, and how the Chinese reads.
2. **Waits for**: UD-17 merged into `main`. Nothing of .1 or .2.
3. **Files**: new `src/core/settings.ts`, `src/store/settings.ts`, `src/pages/Settings.tsx`, with tests. Changed: `src/core/commands.ts` with its test, `src/store/database.ts` with its test, `src/entrypoints/background.ts`, `src/entrypoints/app/main.tsx`, `src/pages/` (`App`, `SidePanel`, texts, styles), `tests/screens/`, `docs/agents/validation.md`.
4. **Change** (P-07, S-09 Appearance, D-04, D-05, D-17):
   - Settings stands at the bottom of the menu, as in the mock, with the part Appearance and in it the language: English (default) or 简体中文.
   - The choice is saved in the database through a command. It holds for every page, the title of the browser tab and the words on the icon, from the first picture of the page on.
5. **Done when**: the owner presses 简体中文 and all of Unidock's own words change at once; after a browser restart they are still Chinese. Titles and texts from Moodle and Ed stay as they are.
6. **Checked by**: tests: a store of the version before keeps its data and starts in English; an unknown value counts as English; the icon's words in both languages. Screen tests of Settings by day and night, in both languages, from 1440 to 320 px, by keyboard, with axe. By hand: the owner reads each page in Chinese, which was never drawn.
7. **At the same time as another**: no. .4 fills the same page.

## .4 · The time zone

1. **Status**: built 2026-12-29.
   - Checked with made-up data: all of 6 except its last sentence. The tests were also run against faults made on purpose, and failed for each.
   - Checked in the built extension, in a separate Edge without any way to a real site and with a made-up zone of Moodle: the notice, "Keep", a place chosen in one tab and followed by another, the same choice after a restart, and "Use".
   - Not checked: the owner's own switch there and back, Chrome, and a real sync with another place chosen.
2. **Waits for**: .3.
3. **Files**: `src/core/settings.ts`, `src/entrypoints/app/main.tsx`, `src/pages/` (`Settings`, `App`, `Banners`, `Deadlines`, `look`, `dates`, texts, styles), with tests, also in `src/core/commands.test.ts`, `src/store/` and `src/sync/run.test.ts`; `tests/screens/`.
4. **Change** (P-16 rules 1 to 4, A-18, S-09 Time zone):
   - The part Time zone: "Same as Moodle" (default) or a place, with an example of the difference and "This only changes how times are shown, not when work is due." The sentence on exams waits for exams.
   - Every time, "today", "this week" and the days of the announcements follow the choice.
   - While computer, Moodle and choice are not all in one zone, each time names its zone, and an opened deadline shows both clocks.
   - The notice offers "Use …" and "Keep …", in place of today's "Got it"; also when the owner is back home and the old choice is still on.
   - How dates on Moodle's pages are read does not change: always in the zone of the Moodle account (D-11).
5. **Done when**: the owner chooses another place and a deadline of 23:55 shows the right time there, with the zone named and both clocks when opened. One press on the notice brings all times back.
6. **Checked by**: the P-16 case of product v4 (Moodle in Melbourne, computer in Kuala Lumpur, 23:55), on both sides of a daylight-saving change; back home with the old choice; a deadline that falls on another day; a sync with another place chosen saves the same points in time. Screen tests of the notice and of Settings in both languages. By hand: the owner switches there and back.
7. **At the same time as another**: no. .5 shows its times.

## .5 · Today is the first page

1. **Status**: built 2026-12-29.
   - Checked with made-up data: all of 6 except its last sentence. The tests were also run against faults made on purpose, and failed for each.
   - Checked in the built extension, in a separate Edge without any way to a real site: a press on the icon opens Today; "Mark done" there takes the row away and still holds after a restart; its "Undo" is in Deadlines.
   - Seen by the owner in their own browser, Chrome, with data of a real sync, 2026-12-30.
   - Not checked: the owner's look beside the mock, and half a day of normal use.
2. **Waits for**: UD-17 merged into `main`, and .4.
3. **Files**: new `src/pages/Today.tsx`. Changed: `src/core/boxes.ts` with its test, `src/core/schedule.ts`, `src/pages/` (`App`, `SidePanel`, `Deadlines`, `Announcements`, `parts`, `dates`, texts, styles), `tests/screens/`, `docs/agents/validation.md`, `README.md`, `README.zh-CN.md`.
4. **Change** (S-03, F-02, P-03, P-18, P-20):
   - Today stands first in the menu, and the icon opens it.
   - "Due in the next 7 days" on a timeline: doubtful dates and overdue work on top, each in words, then the rest, soonest first, with the "Now" mark. Deadlines of pages that are no unit stand under the page's name; completed units are absent. Work handed in keeps its tick until its date, as on Deadlines.
   - "Unread announcements" beside it, with "Show more". A row of either panel opens its card beside it, with the way to Moodle or Ed. Opening marks nothing read (P-06), and there is no "Mark read" (D-10). The card of a deadline is the one of Deadlines, with "Mark done" where P-26 and P-27 allow it.
   - The states of S-03 that can occur: fullest week, empty (headings and the last updated time, no sentence), loading, one site still loading, zones differ, signed out, can't be read, offline, updating, items not read, another account.
5. **Done when**: the owner presses the icon and Today opens. It matches the mock by day and night, apart from the two missing panels and the read buttons. Its deadlines are the overdue, doubtful and next 7 days of the Deadlines page, and its unread ones are those of Announcements.
6. **Checked by**: tests of the choice of rows: overdue, doubtful, handed in, exactly 7 days, a completed unit, a page without a unit code. Screen tests in Edge for each state above, light and dark, both languages, by keyboard, with axe; nothing in any state says or suggests that there are no new grades or materials. By hand: the owner's look beside the mock, and half a day of normal use.
7. **At the same time as another**: no. It is the last.

## Not in this plan

| Left out | Why now | Comes |
|---|---|---|
| "New grades" on Today | needs "Graded on" from each assignment's own page (P-13, D-12); not read yet | with the grades |
| "New materials" on Today | material is not read yet | with the unit page |
| "Mark read", "Mark all read", and any done mark that is sent | sending was never tried (D-10) | with the marks, after the test |
| Settings: Theme | not due; light and dark follow the clock until then | before anyone else uses it |
| Settings: Sources | the cards behind the source icons already show state and last update; the count of checked items and "Moodle's calendar hides some events" are new work | before anyone else uses it |
| Settings: Your data, with "Delete all" | until then removing the extension deletes everything (P-19) | before anyone else uses it |
| Settings: Help, with problem report and version | the owner is the only user | before anyone else uses it |
| Echo360's sign-in | no recording is shown yet | with the videos |
| "?" on the icon for a student who never opens Ed (D-08) | needs a decision; .2 already helps whoever is signed in to Ed | open |

**Later plans**, one line each. None may run beside this one, since all change the same pages; only the test of the marks may, because it writes no code in `src/`.

| Result | Waits for |
|---|---|
| A unit can be opened and its material read, Ed lessons included; "New materials" joins Today | this plan |
| Grades with the course total (P-23); "New grades" joins Today | the unit page; a read-only look at percentages in more units |
| Done and read marks go to Moodle and Ed | the test of the marks |
| Videos, search, Student support | the unit page |
| Ready for others: first pages, the other parts of Settings, account change, dropped units, full disk, problem report | the plans above; a release also needs the written answers from Monash and Ed, which must name P-10 |

## What could go wrong

| Risk | Seen in | Then |
|---|---|---|
| Monash asks for input every time | E11 | happened: .1 is dropped, as above |
| By hand it works, in an inactive tab it does not | .1, the owner's night | Moodle's part is switched off in a further commit, .2 keeps the tab function; the owner decides on P-10 rule 2 |
| Opening Ed does not renew its sign-in | .2, first step | only connecting is built; the banner asks after 14 days at the latest |
| UD-17 changes the lists that Today uses in another way than planned | before .1 | the file lists are corrected here first |
| Chinese text does not fit | .3 | fixed in the styles of .3; a change of layout goes to the owner |
| A task turns out too large for one commit | any | it is split here, and the new part gets the next number |

## Found on the way

- .2: `src/store/database.ts` keeps version 9, because the note on the last try is one more field, not a table. `src/core/schedule.ts`, `src/core/commands.ts` and `src/pages/App.tsx` changed too: the page now says whether it was opened or only looked at again.
- .2: whoever never signs in to Ed gets the tab behind for 20 seconds at every opening of Unidock, because opening lifts the limits (D-09).
- .2: a sign-in that Ed refuses although it has days left is deleted as before, and Ed is then opened once.
- Before .1, the file lists compared with the code after UD-17: `src/sync/run.ts` was missing in .1 and .2 and is added; UD-17 took version 8 of the database, so the settings are version 9; P-27 is added in .5.
- .3: the command that saves a setting is a general one, so .4 needs no change in `src/entrypoints/background.ts`.
- .3 also touched `src/pages/dates.ts` and `src/pages/Announcements.tsx`, without a change in what they do: the type of the languages moved to `core`, and a style that both pages use got a general name.
- .3: Settings can be used while another account hides everything else, and before the first read: the language belongs to the student, not to an account.
- .4: "Keep" ends as soon as the computer or the choice is in another zone, so it is asked again on the next journey, not only on the first (plan decision 5).
- .4: when Moodle, the computer and the choice are in three zones, an opened deadline shows all three clocks. The mock draws two at most.
- .4: Chrome and Edge have no Chinese names for cities ("Melbourne时间"). Six cities have one in `src/pages/dates.ts`; others stay in English. Node has the names, so only a screen test sees this.
- .5: "Undo" stands only in the done list of Deadlines, also for what was marked done on Today (owner, 2026-12-29: "只在“截止日期”里撤销").
- .5: overdue work stands latest first, as on Deadlines, because only four show at first (plan decision 7). The mock drew the oldest first; the owner wanted both alike (2026-12-29: "设计稿也改一下，确保一致性"), so a [new file of it](../product/design-explorations/2026-12-29-all-screens-mock.html) has the latest first on Today, Deadlines and the page of a unit. Nothing else in it changed.
- .5: after seeing Today with their own data, the owner turned that round on 2026-12-30 (P-29, "批准 P-29，按 A"): overdue work has a box of its own above "Due in the next 7 days", and runs from the oldest to the latest there and on Deadlines. With more than four, the latest four show and "Show more" stands above them. Another [new file of the mock](../product/design-explorations/2026-12-30-all-screens-mock.html) draws it.
- .5: units whose announcements were not read yet, and forums that are only on Moodle, are named inside the panel "Unread announcements", so that a short list never looks complete when it is not. The mock does not draw this.
- .5: the two panels stand one above the other below a width of 1200 px, because the timeline needs the room. The mock is drawn at 1440 px.
- Not from this plan: `npm audit` names known faults in packages, `cheerio` among them, which is part of the extension. They concern slowness or a stop on pages built for that. Nothing was changed.
