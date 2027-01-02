<p align="center"><img src="assets/icon/icon.svg" width="112" alt="Unidock icon: a sailing boat in three brush strokes"></p>
<h1 align="center">Unidock</h1>
<p align="center">Moodle and Ed in one place.<br>A browser extension for Monash students.</p>
<p align="center">
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="#what-you-can-do">What you can do</a> ·
  <a href="#before-you-install">Before you install</a> ·
  <a href="docs/README.md">Design documents</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/readme/today-dark.webp">
    <img src="assets/readme/today-light.webp" width="860" alt="The Today page: what is due in the next 7 days on a timeline, with unread announcements, new grades and new materials beside it">
  </picture>
</p>

Your deadlines are on Moodle, your lessons on Ed and your recordings somewhere else again.
Unidock puts them on one page, so that within a minute you know what is due, what your
teachers announced and what to study next.

> [!NOTE]
> **Unidock is being built, and there is nothing to install yet.** Five pages work so far, in
> English and 简体中文: Today, with what is due in the next 7 days and the unread announcements;
> your assignment and quiz deadlines from Moodle; your teachers' announcements from Moodle and
> Ed; the page where you sort your units; and Settings, with the language and the time zone.
> Unidock reads both sites again by itself. The rest of this page describes the plan. The
> pictures show the design, with made-up units and marks.

## What you can do

| You ask | In Unidock |
| --- | --- |
| **What do I have to do?** | Every assignment, quiz and Ed lesson with a due date, from all your units this semester, in one list. It shows what is overdue, what is handed in and which dates have changed. |
| **What did my teachers say?** | Staff announcements from Moodle and Ed in one feed, with the unread ones marked. |
| **What do I study this week?** | Each unit on one page: slides, readings, recordings and Ed lessons, week by week. |
| **What have I finished?** | One done mark per item, shared with Moodle and Ed where they keep one, and your progress in each unit. |
| **How am I doing?** | Every mark, and your course total so far. Where Moodle does not show what each part is worth, you add it once. |
| **Where was that thing?** | One search over units, deadlines, materials, lesson text and announcements. |
| **Where do I get help?** | Direct links to Monash's own pages: extensions, library, IT, health, money. |

Handing in work and answering quizzes stay on Moodle and Ed, one click away.

<p align="center"><img src="assets/readme/unit.webp" width="860" alt="A unit page: the weeks on the left, this week's slides, lesson, recording and files on the right"></p>

## How it behaves

- **Read in place.** Lesson text and videos stay in the order your teacher put them, and the
  videos play right there.
- **Only you mark things.** Unidock never marks something as read or done because you opened
  it. (Once, at the very first sync, announcements more than a week old start as read, in
  Unidock only.) A few Moodle pages count as done once viewed; Unidock says so and loads them
  only when you open them. When you press the mark, it is sent to Moodle or Ed too, where they
  keep one.
- **It says when it is unsure.** If a date could not be read, or two places disagree, the item
  stays in the list with "Check the date on Moodle". An old copy always shows its time.
- **Nothing goes missing quietly.** What Unidock cannot show still has its name and a link to
  the original.
- **Light by day, dark by night,** in English or Simplified Chinese.

<p align="center"><img src="assets/readme/lesson.webp" width="860" alt="An Ed lesson open in Unidock: the slides on the left, text and videos in their original order on the right"></p>

## How it works

- Click the icon and Unidock opens in a tab. There is no website and no server.
- It reads your own Moodle and Ed inside your own signed-in browser, about every 30 minutes
  while the browser is open, and Echo360 when you open a unit's videos.
- To connect or renew a sign-in, it may open an Ed or Echo360 tab in the background for a few
  seconds. When Moodle has signed you out, which it does after about 4 hours without use,
  Unidock asks you to sign in there again. Only you enter your password or code, on Monash's
  own page.
- What it reads stays on your computer. Removing the extension deletes it.

## Before you install

There is no release yet. When there is one, read this first: the browser shows no warning when
an extension is installed this way.

- **What it can reach.** Unidock can read and change these sites as you, but all it changes is
  your own "done" and "read" marks, when you press them:

  | Site | Used for |
  | --- | --- |
  | `learning.monash.edu` | Moodle |
  | `edstem.org`, and Ed's file host under `edusercontent.com` | Ed lessons, announcements and files |
  | `d25zr1xy094zys.cloudfront.net` | pictures in Moodle's texts, and PDFs you open that Moodle keeps there; only loaded |
  | `echo360.net.au` | lecture recordings |
  | `monash.au.panopto.com`, `www.youtube-nocookie.com` | playing videos |
  | `i.ytimg.com`, `s-cloudfront.cdn.au.panopto.com`, `content.echo360.net.au` | only the pictures of YouTube, Panopto and Echo360 videos. They show before you press Play, so these sites then see your computer's address and which video it is |

- **Use your own computer,** not a University one. If you share it, use your own browser
  profile: anyone who can use your profile can see what Unidock saved.
- **It is not made or approved by Monash or Ed.** Their rules do not clearly allow it, so
  nothing is released before both have answered in writing. See the
  [terms and privacy check](docs/research/2026-12-19-terms-and-privacy.md).
- **Download it only from this repository's Releases page.**

## Installing (planned)

Requirements: Chrome or Edge on a computer.

1. Download the zip file from the Releases page and unpack it into a folder you will keep.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Switch on "Developer mode". It has to stay on.
4. Press "Load unpacked" and choose the folder.
5. Unidock's first page opens. Sign in to Moodle and Ed on their own pages when it asks.

**Updating.** Unidock does not update by itself. Download the new zip, replace the files in the
same folder, and press the reload button on the extension's card. Your saved data should stay;
this will be confirmed with the first release.

## Limits

- Monash only, in Chrome and Edge on a computer. No phones, Safari or Firefox.
- Nothing is read while the browser is closed.
- Files and videos are not copied, so they need a connection. Deadlines, announcements, lesson
  text and grades can be read offline.
- Search does not look inside files.
- A deadline that a teacher mentions only in class or in a text cannot be found.
- Exam dates from Monash's exam timetable, and reading lists (Leganto), are planned, not promised.
- Not proven yet: sending done and read marks,
  what each part of a unit is worth, and, in Edge, background reading and playing recordings.
  In Chrome, background reading and playing recordings worked in small tests.

## What Unidock never does

- It never posts, submits or answers anything on Moodle or Ed. The only thing it changes there is your own "done" and "read" marks, when you press them.
- It never asks for, stores or captures your password or MFA code.
- It never shows or keeps social content: student threads and replies, chat, private messages, discussion forums or participant lists. Staff announcements are the exception: Unidock does show those.
- It never marks anything read or done just because you opened it. A few Moodle pages count as done once viewed; that is Moodle's own rule, and Unidock tells you before you open one.

## Project documents

Everything decided so far is in [docs/](docs/README.md): what Unidock must do, what it promises,
every screen, and the research behind them. The rules for coding agents are in
[AGENTS.md](AGENTS.md). `python3 scripts/check.py` checks the documents and the code.

## Problems and suggestions

Open an [issue](https://github.com/Arshi117/Unidock/issues). Issues are public, so leave out
your name, units and marks. For a security problem, see [SECURITY.md](SECURITY.md) instead.

## Not affiliated

Unidock is an independent student project. It is not made, endorsed or supported by Monash University, Moodle or Ed. Their names are used only to say which services Unidock reads.

## License

[MIT](LICENSE)
