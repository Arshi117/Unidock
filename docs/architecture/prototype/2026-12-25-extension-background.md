---
type: experiment
status: supports
date: 2026-12-25
task: UD-12
scope: Whether a real extension can read Moodle and Ed in the background, keep data, open quickly and notice a full disk (E10)
topics: [extension, background, storage, speed, sign-in, video]
---

# Probe E10: reading in the background from a real extension

Serves D-05 to D-09, D-13 and D-15 in the architecture draft; P-04, P-09, P-19. Owner, 2026-12-25: "现在跑".

## Contract (written before running)

```
Question: Can a real extension read Moodle and Ed in the background, keep what it read, open quickly, and notice a full disk? (D-05, D-06, D-07, D-08, D-09, D-15; P-04, P-19)
Decides:
  1 background reading  works -> D-06 and D-08 stand; fails -> one inactive tab per site, P-04 gets a new version
  2 keeping data        works -> D-05 stands; fails -> key-value store
  3 quick opening       works -> D-04 and D-05 stand; fails -> measure what is slow before choosing screens
  4 nearly full disk    works -> D-15 stands; fails -> warn only at the first failed save
  5 video players       works -> P-09 passes; fails -> that player gets the original link
Hypothesis: all five work.
Control: the same Moodle call from a Moodle tab; the same player on an ordinary web page in view.
Measure and success:
  1 With no Moodle or Ed tab open: account ID, unit list, one month of calendar, one assignment list, one grade page and one Ed lesson list are read; counts equal those in the tab. Alarms: 4 in a row, each within 5 minutes of its time, after the background program was stopped in between. cheerio reads the page there.
  2 The saved records are the same after the background program stops, after a browser restart, and after replacing the folder with a new version.
  3 With made-up data for 12 units (about 3,000 items, 20 MB of text): Today shows saved data in under 1 second in at least 19 of 20 openings.
  4 On a small test disk: the 20 MB trial save fails while a 100 KB save still works. Also noted: the size of the real saved text.
  5 YouTube plays past 1 second in a visible window, with caption text shown; a hidden recording launch signs Echo360 in; a PDF opens and is left by keyboard.
Failure: a part misses its number twice in a row.
Stop when: every part has two results, or after 3 hours of machine time (part 1 needs 2 hours of waiting for alarms), or at the first "too many requests".
Real: Chrome with a new profile, the owner's own sign-in, Moodle and Ed, read-only. Fake: the 12 units of part 3; no Unidock screens.
Skipped: any done or read mark; activities that Moodle ticks when viewed; the exam timetable; Edge, except part 1 once.
Side effects: view records as a normal visit leaves. The test extension is loaded only into the new profile. The test disk is a file made for it, removed only with the owner's yes.
Privacy: the owner signs in themselves; the sign-in page is never read; counts and times are printed, no names, titles or grades; the code stays in the ignored prototype folder.
```

How it is run, fixed before the first line of code:

- Parts 2 and 3 use made-up data only, in their own new profile, so a browser restart does not cost the owner a second sign-in.
- The test program never attaches to the background program during part 1, because a debugger keeps it alive. The extension writes its own log, read afterwards from one of its pages.
- Part 4 needs a small disk, which Windows makes only with administrator rights: it waits for the owner's yes.

## Verdict

**Supports**, for Chrome. A real extension reads Moodle and Ed in the background every 30 minutes with none of their tabs open, keeps its data, opens in under a second, sees the free space of the disk, and signs Echo360 in without the student. Part 1 was not run in Edge.

Two things came out differently from the plan: a long background run is stopped after 30 seconds unless each step calls the browser (1b), and the trial save of part 4 is not needed.

## Result (run 2026-12-25)

| Part | Result |
|---|---|
| 1 Background reading | One read with no Moodle or Ed tab open: account ID, units, calendar month, assignment list, grade page, Ed account, courses and lesson list all read in 3.5 s; every count equal to the one in the sites' own tabs, none of them empty. cheerio (small build) reads the pages there. **Alarms**: 4 of 4 in a row, 0.05 to 0.08 s after their time; each started the background program anew; all six steps worked each time, with the same counts, in 3.6 to 4.8 s. No Moodle or Ed tab was open from before the first alarm until after the last |
| 1c Third-party cookies blocked (added after the check) | A small page of our own confirmed that the block worked. Two reads after it: all six steps worked, with the same counts |
| 1d Signed out (after all sign-ins were cleared) | The data call says "login required". Moodle's start page cannot be fetched at all ("Failed to fetch"), as if offline. The assignment and grade pages still answer without an error, so an answer alone proves nothing |
| 1b A long background run (added after an independent check of the test; made-up data, local server, headless) | Only requests and database writes: stopped at 30 s, in Chrome and Edge. With one extension call at each step: ran the full 240 s in both, 395 and 394 steps |
| 2 Keeping data | Chrome 159.0.8154.113 and Edge 159.0.4402.78: the background program was gone after 40 s and started anew; the 3,000 made-up records (21 MB) were the same after that, after a browser restart and after loading a new version from another folder; same ID; the step that updates old tables ran |
| 3 Quick opening | Today with 165 rows, from opening the page to rows on the screen: Chrome 85 to 403 ms, Edge 125 to 554 ms, 20 openings each, the first after a restart included |
| 4 Nearly full disk | **A better way than the trial save.** With `unlimitedStorage` the browser's estimate gives exactly the free space of the disk, in Chrome: 61.02 of 61.02 GiB on one disk, 26.33 of 26.33 GiB on another. Without that permission it said 10 GiB both times. Edge gave the same number as Chrome on the first disk. No small test disk was needed; a disk that is really full was not tried |
| 5 Players | YouTube played in a visible window (3.7 s, went on after the window was covered). Caption text was drawn on a video that has captions, not on the first one tried. A made-up two-page PDF opened in the browser's own viewer and Tab left it after 15 presses. **Echo360 by an inactive tab**: reached in 7.7 s without input, third-party cookies blocked; the tab closed itself, and the lecture list was then read from the extension's page. The link was called with `triggerview=0` and has no completion in Moodle. A signed-in Echo360 page also opened in a frame of the extension, with the block still on |
| 6 Grading time (added; for P-13) | "Graded on" with a date stands on the own page of every graded assignment looked at; none of them is ticked by viewing |

- `persist()` answered "no" in both browsers in a new profile. `unlimitedStorage` alone protects the data from clean-up, by Chrome's documentation.
- Tab leaves the YouTube player after 2 presses while its controls are hidden. In one headless run on 2026-12-24, with its list of other videos open, 35 presses did not leave it.

## What was real, fake and skipped

- Real: Chrome 159 with a new profile, the owner's own sign-in, Moodle, Ed and Echo360, read-only. Fake: the data of parts 1b, 2 and 3, and the PDF.
- Parts 2, 3 and 1b ran without a visible window. The list in part 3 had none of the mock's styling.
- An independent check of this test and of the architecture draft came before the last parts; 1b, 1c and the completion check before the Echo360 launch come from it.
- No done or read mark was sent, and no recording was played.

## Not checked

- Part 1 in Edge: needs another sign-in there. The contract planned it once.
- Alarms after a restart of the browser or an update; the extension being there by itself after a restart; replacing the files in the same folder (a second folder with the same ID was loaded instead).
- A disk that is really full, and the size of the real saved text.
- Whether an inactive tab renews Moodle itself after Monash has signed the student out.
- The Echo360 launch, the PDF and the signed-out check were done once, not twice as the contract says. The same player on an ordinary page was compared only for YouTube, on 2026-12-24 and 2026-12-25.
- Caption text in Echo360; YouTube and Panopto playing with third-party cookies blocked.

## Left behind

The sign-ins, cookies and the Ed token were cleared and the window closed. Test profiles without any sign-in, but with their browsing history, are still in the temp folder and in the ignored prototype folder; deleting them needs the owner's yes.
