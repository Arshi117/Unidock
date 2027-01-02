# Development plan 8: videos, search and Student support

- State: approved by the owner 2027-01-01 ("按推荐全部批准", UD-22), with all three questions below answered as recommended, and P-36 with it. All five parts are built, repaired after the owner's first try, and signed off 2027-01-02 ("完成").
- Goal: videos and lecture recordings play inside Unidock, one search finds everything that is saved, and Student support leads to Monash's own services.
- Builds on: [product v4](../product/2026-12-25-product-v4.md) (P-03, P-05, P-09, P-14, P-18, P-24, PN-05, PN-06; H-02 to H-08), [experience spec v4](../product/exp-spec/2026-12-25-v4-screens.md) (S-06, S-07, S-08, S-10, A-08, A-13, A-19), [architecture v1](../architecture/2026-12-25-architecture-v1.md) (D-05 to D-09, D-13, D-14, D-17), probes [E3b](../architecture/prototype/2026-12-17-lms-access.md), [E9](../architecture/prototype/2026-12-24-video-in-extension-page.md) and [E10](../architecture/prototype/2026-12-25-extension-background.md), the [mock of all screens](../product/design-explorations/2026-12-30-all-screens-mock.html).
- Follows [plan 7](2027-01-01-grades-course-total.md) and takes over the third row of its "Later plans". It overturns nothing that was built.
- Branch `claude/ud-22-videos-search-support`, from commit `888824d`, in its own worktree. UD-22 covers this plan and its building.

**One plan, not three.** Search and Student support need nothing from the videos. But all three change the same files (the side panel, `App.tsx`, the texts, the styles, the screen tests), so they cannot be built side by side, and three plans would only mean three approvals and three merges. The plan can end after .3, and each part is usable alone.

## For the owner to decide

All three were answered as recommended on 2027-01-01. P-36 stands in product v4 since the same day.

| | Question | Recommended | Without an answer | Needed for |
|---|---|---|---|---|
| 1 | **May the extension ask for what videos and search need?** One permission, `declarativeNetRequestWithHostAccess`: it changes two headers, only in the player frames that Unidock itself opens, because YouTube and Panopto refuse to play otherwise (E9). Three sites: `echo360.net.au` (reads the list of lectures, plays them), `monash.au.panopto.com` and `www.youtube-nocookie.com` (play videos). One package, MiniSearch 7.3.0 (free, MIT, needs no other package) | **Yes to all five.** You accepted them in the architecture on 2026-12-25 (D-06, D-13, D-14), and the READMEs name the sites already. The browser shows no warning for them, because Unidock is loaded by hand | none is added: videos stay links to their sites, and .4 is not built | .1, .2, .4 |
| 2 | **May I look once at your own pages when .1 and .2 begin?** In ego-browser, reading only: how a unit's recording link and Echo360's list of lectures are built, and how a video stands in one Ed lesson and one Moodle page. Opening the recording link signs you in to Echo360, as your own click does. I play nothing and record only the structure: no names, unit codes, titles or keys | **Yes.** Echo360 publishes no description of its list, and E3b noted only that it holds videos, titles and dates | .2 goes first and .1 waits | .1, .2 |
| 3 | **How does a video stand on a page?** S-07 wants a sentence when a video cannot be played, but Unidock cannot see into the frame of Echo360 or Panopto | **The player loads when you press Play, "Open on YouTube" (or Echo360, Panopto) always stands under it, and the sentence comes only where the player reports an error.** Now [P-36](../product/2026-12-25-product-v4.md) | the recommended way is not built; videos stay links | .1, .2 |

**The approval also decides**

4. **Student support keeps its 38 links, with one changed.** All 38 were opened on 2027-01-01 and each leads to a working page. "International students" now leads to the general contact page, so it gets `monash.edu/students/support/international`. "Exam rules" and "Study skills" have moved and get their new addresses. WES still opens its sign-in page, and Monash's own pages link to it there, so it stays.
5. **Only what the site itself shows as a video becomes a player.** A link to YouTube in a sentence stays a link.
6. **The list of lectures is kept on the device**: title, date and the address of each, like names of files (P-05). So search finds a lecture once its unit's Videos were opened. Recordings are never saved (PN-06).
7. **New words.** "No videos in this unit" stands only when everything was read. Otherwise the page says what was not read.
8. **Search leaves out** quiz questions, your answers, marks, feedback and percentages; S-08 does not name them. What you type is kept nowhere and stands in no address.
9. **In Chinese** the groups and links of Student support are translated. Names such as WES, Allocate+ and Monash Connect stay. The pages behind them are in English.

## The tasks

| | Task | Priority | What can be seen when it is done | Waits for | Status |
|---|---|---|---|---|---|
| .1 | Lecture recordings play in Unidock | P0 | "Videos" on the page of a unit lists its lectures; a press plays one | questions 1, 2, 3 | built |
| .2 | Videos in lessons and pages play in place | P0 | an Ed lesson with YouTube and Panopto videos plays them between its texts | .1; questions 1, 2, 3 | built |
| .3 | Every video of a unit in one list | P1 | "Videos" also lists those of lessons and pages; under an open slide stand its own | .1, .2 | built |
| .4 | Search across all units | P0 | typing in the side panel finds units, deadlines, material, texts and announcements | question 1 | built |
| .5 | Student support | P1 | a page with 38 links in 8 groups, and your Moodle pages that are no units | nothing | built |

**Why this order.** .1 is the riskiest. It signs in to a third site through a tab behind, and reads a list nobody has built a reader for; each was tried only once, in Chrome (E10). If it fails, the recordings stay links and .3 loses its main content, so it comes first. .2 uses the player box of .1, and .3 collects what .1 and .2 found. .4 and .5 wait for no other task; .4 comes first because it is the larger one and a promise of its own (R-05d).

**Where it can be cut**: after .3 (videos are complete) and after .4. What is left then becomes a plan of its own.

## How it runs

- One ID, one branch, one worktree, one session. Tasks in order, one commit each, message `UD-22.1: …`. The same commit updates Status here and says what was checked and what was not.
- Before .1: take `main` into the branch, run `npm ci`, compare the file lists below with the code.
- A task changes only the files it names and their tests; anything else goes under "Found on the way".
- `python3 scripts/check.py` is green after every task. The same error after three fixes: stop and tell the owner.
- The extension is loaded from the worktree's `output/chrome-mv3` only, because its ID is fixed.
- After the last task: take `main` in again, run the checks, go through every "Done when" with evidence, report Checked and Not checked, and stop. No merge and no push.

**Rules for all**

- Nothing is sent to Moodle or Ed, and no video marks anything done (P-15). Playing counts as a view on Echo360, Panopto or YouTube, as it does there.
- All requests go through `src/connectors/gate.ts`. Outside HTML is shown only by `src/pages/Cleaned.tsx`. The frame of a player is made from a checked number, never from an address a teacher wrote.
- What was not read is never shown as nothing there (H-03).
- Another account sees none of it: not the lectures, not the index (P-17).
- No title, search word, address or key in a log or an error message.
- Made-up data in all tests, written before the code; no test reaches a real site. Each look at the owner's account needs their yes; question 2 covers the one it names.
- All text in English and 简体中文, everything by keyboard. A test counts only if it fails when the code is broken on purpose.

## .1 · Lecture recordings play in Unidock

1. **Status**: built 2027-01-01, not yet tried by the owner. The look of question 2 was done the same day, with the owner's yes; what it showed is under "Found on the way".
   - Checked: all tests and screen tests named in point 6, with made-up answers, and twelve faults put into the code on purpose, each of which made a test fail.
   - Also checked while .2 was built: the built extension in Chrome and Edge with made-up sites on this computer. It finds the recording link, signs in through a tab behind, closes that tab, lists the lectures and plays one with that sign-in. No other tool was opened.
   - Not checked: a real lecture inside Unidock, and whether its player starts by itself after the press. The owner tries both.
2. **Waits for**: the owner's answers to questions 1, 2 and 3. The look comes first.
3. **Files**: new `src/connectors/echo360.ts` with a fixture, `src/core/videos.ts`, `src/store/videos.ts`, `src/sync/recordings.ts`, `src/pages/Videos.tsx`, `src/pages/Player.tsx`. Changed: `src/connectors/` (`gate`, `moodle`, `moodle.fixture`), `src/core/commands.ts`, `src/store/database.ts`, `src/university/monash.ts`, `src/entrypoints/background.ts`, `src/pages/` (`App`, `Unit`, `SidePanel`, texts, drawings, styles), `wxt.config.ts`, `permissions.json`, `scripts/check_permissions.py`, `scripts/check_layers.py`, `tests/screens/`, `docs/agents/validation.md`.
4. **Change** (P-09, P-36, S-06, S-07, D-06 to D-09, D-13):
   - "Videos" is the fifth button on the page of a unit. When it is opened, Unidock finds which of the unit's tools on Moodle is Echo360. It reads the page that leads to the tool, without sending it on, and keeps only the site's name. Other tools, such as Studiosity, are never opened.
   - Once per browser session it opens the recording link in a tab behind, with the sign that Moodle counts no view (D-09), and closes the tab again. Then it reads the list of lectures. Until then the page says "Sign in to Echo360 to watch".
   - Each lecture stands there with title and date, the newest first. A press opens it with its player. "Skip this video" comes before the player.
   - If the sign-in or the list fails, the unit's recording link stands there instead.
   - Echo360 joins Moodle and Ed in the side panel once a unit has recordings. Offline: "Needs a connection".
5. **Done when**: the owner opens "Videos" of a unit with recordings, sees the lectures that Echo360 lists, and plays one without opening Moodle or Echo360.
6. **Checked by**: tests: a unit with one recording link, two, none; a tool that is not Echo360, never opened; signed in, signed out of Moodle, a tab that never arrives, one the student has clicked on, no window open; a list that is full, empty, changed, refused; a lecture without a video or a date; a second opening in the same session, without a tab; another account; a completed unit; a store of the version before. The permissions check fails on any other site or frame. Screen tests of these states by day and night, both languages, 1440 to 320 px, by keyboard, with axe, with a made-up player. By hand: the built extension in Chrome and Edge with made-up sites; the owner plays one real lecture in the browser they use, full screen too, and if they can once in the other.
7. **At the same time as another**: no, all later tasks change the same files.

## .2 · Videos in lessons and pages play in place

1. **Status**: built 2027-01-01, not yet tried by the owner.
   - Checked: all tests and screen tests named in point 6, and ten faults put in on purpose, each of which was caught.
   - Checked in the built extension, in Chrome and Edge: with made-up sites on this computer, both header rules work on Unidock's pages and change nothing on other pages. A real public YouTube video played with sound at once after the press, and for a number that does not exist the page said that the video can't be played.
   - Not checked: a real Panopto video, which needs the owner's sign-in.
2. **Waits for**: .1; the look of question 2 at one Ed lesson and one Moodle page.
3. **Files**: new: a file with the two header rules. Changed: `src/connectors/` (`ed`, `ed.fixture`), `src/core/` (`videos`, `material`), `src/store/database.ts`, `src/pages/` (`Cleaned`, `Player`, `Viewer`, texts, styles), `wxt.config.ts`, `permissions.json`, `scripts/check_permissions.py`, `tests/screens/`, `docs/agents/validation.md`.
4. **Change** (P-09, P-14, P-36, S-07, D-13):
   - A YouTube, Panopto or Echo360 video stands at its place in the text, as a box with its name and "Play". This holds wherever Unidock shows such a text, announcements included.
   - A video slide of Ed shows its player instead of a line.
   - Ed's lessons were saved without the addresses of their videos, so the next sync reads them once more. What is saved stays until then.
   - The two header rules hold only for frames that Unidock's own pages open; the permissions check holds them to that.
   - Any other video, such as one from another site or a file on Moodle, stays a line with its name and "Opens on Moodle" (or Ed).
5. **Done when**: the owner opens an Ed lesson with videos, reads and plays them in the order the teacher gave, and Tab leads past each player.
6. **Checked by**: tests: each form of address of the three players, a list of videos, a start time; an address that only looks like one of them, a number with other signs in it, a script in the name: none becomes a frame; a video slide with an empty or unknown address; old saved lessons, online and offline; no frame before "Play"; the player's error. Screen tests: no video, one, five on a page, offline, 320 px. By hand: in the built extension a public YouTube video plays in Chrome and Edge; the owner plays one real Panopto video.
7. **At the same time as another**: no.

## .3 · Every video of a unit in one list

1. **Status**: built 2027-01-01, not yet tried by the owner.
   - Checked: all tests and screen tests named in point 6, and seven faults put in on purpose, each of which was caught.
   - Not checked: one unit beside Moodle and Ed, by the owner.
2. **Waits for**: .1 and .2.
3. **Files**: `src/core/videos.ts`, `src/store/` (`videos`, `material`), `src/pages/` (`Videos`, `Viewer`, `Cleaned`, `Player`, `Unit`, `App`, texts, styles), `tests/screens/`.
4. **Change** (P-09, A-13, S-06, S-07):
   - "Videos" lists the lectures, then the videos of the unit's lessons and pages, each with the place it stands in and its source. A press opens that page at the video and plays it.
   - In a lesson the videos of the open slide stand under it in the list on the left, with the playing one marked. A press plays it and moves the page to it. Pressing the open slide again folds them away. In a narrow window the bar says how many there are.
   - It is made from what is saved; no extra request.
5. **Done when**: the owner opens "Videos" of a unit, presses a video from an Ed lesson, and it plays at its place in the lesson.
6. **Checked by**: tests: the same video twice in a unit; a slide without a name; a lesson that is timed, closed or gone; a page that Moodle ticks by viewing, which is not opened for the list; a unit only on Ed; lessons not read yet, where "No videos in this unit" must not stand. Screen tests of both lists, by keyboard, the focus after a press, the bar below 800 px. By hand: one unit beside Moodle and Ed, by the owner.
7. **At the same time as another**: no.

## .4 · Search across all units

1. **Status**: built 2027-01-01, not yet tried by the owner.
   - Checked: all tests and screen tests named in point 6, and sixteen faults put in on purpose, each of which was caught. Measured with 3,000 made-up entries (5.7 million characters): a search takes at most 54 ms (limit 100), the index at most 9 MB of memory (limit 100) and 2.8 MB on disk; making it takes 0.4 s in steps of at most 13 ms.
   - Not checked: five words of the owner's choice, on their own units.
2. **Waits for**: question 1, for the package. Not for .1 to .3, but it also finds what they saved.
3. **Files**: new `src/core/search.ts`, `src/store/search.ts`, `src/pages/Search.tsx`. Changed: `package.json` and its lock file, `src/store/database.ts`, `src/pages/` (`App`, `SidePanel`, `Announcements`, `Unit`, texts, drawings, styles), `tests/screens/`, `docs/agents/validation.md`.
4. **Change** (P-14, P-18, PN-05, S-08, A-08, D-14):
   - A box with a magnifier at the top of the side panel. Results open while typing, grouped: units, deadlines, materials, page and lesson text, announcements, and completed units last, marked "Completed".
   - Each result has its unit, and the words that were found are marked. The chosen one is shown on the right with "Open" and the way to the original site. The unit filter works here too, and "Back" returns to the results.
   - It finds beginnings of words and small typing mistakes, in English and in Chinese.
   - The index is made from the saved data in small steps ("Still indexing {n} items"), is saved, follows each sync, and is made again when it is damaged.
   - It works offline. With no result it says what search covers.
5. **Done when**: the owner types a word they remember from a lesson of any unit, sees it under "Page and lesson text", and opens that slide.
6. **Checked by**: tests: each group; a word in a current and in a completed unit; an assignment that stands only once; Chinese words, one sign, a typing mistake; signs such as `<` and `(`; no result; an item that changed, is gone, or came with the last sync; an index that is half made, damaged, or from the version before; another account; that quiz answers, marks and feedback are not found. Measured with 3,000 made-up items: a search under 100 ms and an index under 100 MB, the limits of D-14. Screen tests of S-08's states, by keyboard, with the focus staying in the box while typing. By hand: five words that the owner chooses.
7. **At the same time as another**: no.

## .5 · Student support

1. **Status**: built 2027-01-01, not yet tried by the owner.
   - Checked: all tests and screen tests named in point 6, and six faults put in on purpose, each of which was caught. All 38 addresses were opened once more on 2027-01-01: each answered without leading elsewhere, and the title of its page fits the name of the link.
   - Not checked: what is behind the sign-in of WES, and the owner's own Moodle pages that are no units.
2. **Waits for**: nothing.
3. **Files**: new `src/university/support.ts`, `src/pages/Support.tsx`. Changed: `src/core/units.ts`, `src/store/moodle.ts`, `src/pages/` (`App`, `SidePanel`, texts, styles), `tests/screens/`, `docs/agents/validation.md`.
4. **Change** (P-24, P-03, S-10, A-19, D-17):
   - "Student support" in the side panel opens a page with the 8 groups and 38 links of the mock, with the changes of point 4 above, in one fixed order.
   - First stands "On your Moodle": the student's Moodle pages that have no unit code. Without any, the group is left out.
   - Each link opens in a new tab. Nothing is read from these pages and no press is counted. So no new site is needed.
5. **Done when**: the owner opens Student support, finds their own Moodle pages that are no units on top, and a press on any link opens the page its name says.
6. **Checked by**: tests: Moodle pages without a code, none, before the first read, with another account signed in; every address is on a Monash site and begins with `https`, and no two are the same. Screen tests of S-10's states, both languages, 1440 to 320 px, by keyboard, with axe; that no request goes out. By hand: each of the 38 addresses is opened once more, and its title compared with the name of the link.
7. **At the same time as another**: no, it is the last.

## Not in this plan

| Left out | Why | Comes |
|---|---|---|
| Videos that lie on Moodle itself, and other players such as Vimeo | not one of the three players (D-13); they stay a line with the way to them | when units turn out to use them |
| Downloading recordings | P-09 | not planned |
| Searching inside PDFs | PN-05 | when title search is not enough |
| The permission `webRequest`, which would name the site of a refused PDF | a question of its own, still with the owner | with their answer |
| The note in both READMEs on what works so far | it was behind before this plan | before a release |

**Later plans.** None may run beside this one, since all change the same pages. Only the test of the marks may, because it writes no code in `src/`; it needs the owner's yes each time.

| Result | Waits for |
|---|---|
| Done and read marks go to Moodle and Ed | the test of the marks |
| Join or part a unit on Moodle and Ed by hand (A-10): where two entries have the same unit code and no clear match, the page of the unit asks once whether they are the same, and remembers the answer through every sync; it can be changed in Manage units. Takes up .4 of [plan 6](2026-12-31-ed-dates-quizzes-match.md), dropped then because a match is rarely wrong | a product decision on its wording, its place, and a course that already belongs to another unit |
| Percentages from Moodle's column | a unit that shows it |
| Ready for others: problem report, first page, deleting data, the 38 links opened again | the written answers of Monash and Ed |

## What could go wrong

| Risk | Seen in | Then |
|---|---|---|
| Echo360 cannot be signed in from a tab behind, or its list looks different | the look, .1 | the recording link stays, as S-07 draws it; .2 to .5 go on |
| The unit's recording link cannot be told from other tools without sending the student on | the look | stop and ask; no tool is opened on a guess |
| Recordings do not play in Edge (never tried), or where third-party cookies are blocked | .1, .2, by hand | the link under the player; the owner decides whether that is enough |
| Reading all Ed lessons once more makes one sync long | .2 | it goes on in the next one (D-08); the time is measured with made-up lessons |
| The index is slower or larger than D-14 allows | .4, measured | stop and ask; D-14 names this as the time to decide again |

## Found on the way

- P-36 was approved without scored options and without a new mock: the mock already has the box with "Play"; only the link under it is added.
- All 38 addresses of Student support were opened on 2027-01-01, without signing in, and the title of each page was compared with the name of its link. What is behind a sign-in was not looked at.
- In Moodle's public code (version 4.5, read 2027-01-01) `triggerview=0` skips the step that records a view and ticks completion, for both ways of leading to a tool. That Monash's site does the same is not proven; E10 used it once.
- In the same code a YouTube video in a text is not always a frame: one of Moodle's players writes the address into an attribute of a `video` element. Which one Monash uses is part of the look.
- The look of question 2 (2027-01-01, the owner signed in to Moodle; only structure was kept):
  - Moodle's page that leads to a tool holds one form, `ltiLaunchForm` or `ltiInitiateLoginForm`, whose address names the site. So Echo360 is told from the other tools without sending the student on. The page does not say which account it belongs to; that is asked just before.
  - The recording link ended at Echo360's page of the unit without any input, and Moodle did not tick the activity. That page's address holds the number of the list.
  - The list names each lecture with its start in UTC. An entry of a kind nobody has seen is not left out in silence: the page says that Echo360 lists something more. Signed out, Echo360 sends the request on to a sign-in; for an unknown list it answers with a server error.
  - On Ed, a video between the texts is a `video` element with a YouTube or Panopto address, and a video slide holds its address apart. On Moodle, YouTube is an embedded frame, and a file that Moodle plays itself stays a link.
- A text is no longer made anew when the network goes or comes, because that would stop a video that plays. Its links and pictures are changed where they stand.
- Announcements from Ed that are older than the part a sync reads again keep a line in place of a video, with the way to Ed.
- "Videos" counts the pages and lessons that were not read, such as a timed lesson or a page that Moodle ticks by viewing, and says so under the list. Such a unit never says "There are no videos".
- A slide with one video has no list under it, as S-07 says.
- Two tabs behind can now be open at once, one for Ed and one for Echo360, so the background program remembers all of them and closes each.
- Search finds a deadline only among the deadlines, and a lesson only among the materials, so nothing is listed twice. A deadline has no page of its own in Unidock, so its result leads only to its site.
- Names of files in folders are found as materials too. What stands inside files is not, as PN-05 says.
- A folder that is opened from Today now gets the keyboard, as one opened from the search does. Before, it stayed at the title of the unit.
- The links of Student support stand there also while another account is signed in, because they are the same for everybody. Only "On your Moodle" is left out then.
- Before the first read, when nothing is on its way, "On your Moodle" says "Not read yet". Left out, it would look as if there were no such pages.
- Found by the owner while trying it (2027-01-02), all older than this plan:
  - **Weeks stood the latest first.** The owner: the current week first when Unidock can tell it, all others in order, and without a current week simply in order ("直接正序排列"). This replaces the order in decision 8 of [plan 5](2026-12-30-unit-material.md); the rest of that decision stays. The current week is the one Moodle marks. What is no week, such as a dashboard or a schedule, stands where Moodle has it. "Videos" and the search follow the same order. "Materials to do" on Today keeps its own (P-30 rule 3).
  - **Two texts were named as not read after every sync.** A look at the owner's Moodle, reading only and with their yes: both stand on the page of their section with nothing in them, in 19 units, and Moodle shows nothing there. Unidock took "nothing in it" for "not read". An item whose place on the page is known and empty now counts as read, and has no line, as on Moodle. One with anything unknown in it is still named. A text that had words and is suddenly empty keeps them for a day, as pages do (P-21).
  - **One unit stood in the menu twice**, once from Moodle and once from Ed. A look at the two lists of courses, reading only and with the owner's yes: Ed had "SSB" behind the code and the campus in its field for the semester, so only the name of the course said "Summer B 2027". The name now tells the semester where the other two name none (P-03).
  - **The same must not wait for the next new spelling** (the owner: "之后遇到这种情况怎么办"). What the semester leaves unmatched is now matched by unit code and year, when each site has exactly one left that fits and the semesters do not speak against each other. So a semester written in a way Unidock does not know no longer parts a unit. Accepted cost: a retaken unit whose two sites are of different semesters of one year, one of them unnamed, and without their own partners, would be joined wrongly.
  - Anything less clear stays apart, and the student cannot join it yet. The owner put that off to a later task (2027-01-02: "手动配队还是先放在后面的任务去加上吧"); it stands below under "Later plans".
