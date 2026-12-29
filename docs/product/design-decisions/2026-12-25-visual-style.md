---
type: product
status: approved
date: 2026-12-25
task: UD-12
scope: How Unidock looks and moves (P-11), with its own icon, the side panel and the icons every screen shares
topics: [style, icon, glass, timeline, side-panel, motion, icons]
supersedes: 2026-12-24-visual-style.md
---

# Visual style decision v4 (P-11)

- State: **approved** by the owner 2026-12-25 ("批准这些草稿"). The owner chose the icon on 2026-12-25 ("6吧"). Belongs to: [product decisions v4](../2026-12-25-product-v4.md)
- Replaces the [visual style of 2026-12-24](2026-12-24-visual-style.md). Its text is kept, except the change below. P-08, the accessibility floor, binds this document.
- Drawn on every screen in the [mock of all screens](../design-explorations/2026-12-25-all-screens-mock.html) (made-up data).

## Changed since 2026-12-24

| Part | Before | Now | Why |
|---|---|---|---|
| Unidock's own icon | a plain violet square stood for it in the mock | a sailing boat in three brush strokes, black on white | owner, 2026-12-25: "我们先设计一个图标", then "参考一下梵高简笔画风格", "不要有颜色" and "6吧" |

## Decision

**P-11 Visual style: soft clay and Apple-style glass, with a timeline, a grouped side panel, hand-drawn icons and a soft press** — *owner, 2026-12-17: "26 软陶", then "还想有timeline，还有这个软陶风格也可以参考apple的玻璃板设计"; later "再参照一下这个网站的风格" (soundiiz.com/webapp/home), keeping its source rail, outlined tool cards and faint texture; light or dark: "随着时间变化吧". 2026-12-23, after seeing them drawn: the side panel ("用它，加风格") and the press feel ("用回弹弱"). 2026-12-23 and 2026-12-24: the changes listed in the [version of 2026-12-24](2026-12-24-visual-style.md); 2026-12-25: the icon*

- Scope: the style, Unidock's own icon, the side panel, the icons and the movement. Which groups a screen shows and where they go is decided screen by screen, on the mock and in the [experience spec](../exp-spec/2026-12-25-v4-screens.md).

### Style

1. **Soft clay base**: the interface is one soft, light grey material (about `#e8ebf1`); small elements such as counters, chips and small buttons are pressed into it or rise out of it with paired light and dark shadows. Rounded corners, one muted red for urgent items.
2. **Apple-style glass layer**: main panels are translucent, blurred glass over the clay base and a faint colour glow, in the spirit of Apple's glass design (a style reference, not a copy of Apple's interface).
   - The glass must read clearly (owner, 2026-12-17: "玻璃感不是很明显"): by day a bright rim lit from the top left, a soft highlight and a floating shadow. At night the rim is one thin pixel of faint white, with no highlight, and the colour glow behind is weaker.
   - The background stays the clay base with its soft colour glow and faint texture (owner: "之前的背景别换呀"); no added colour shapes.
   - Panels that hold text, the side panel included, are frosted and more opaque. Glass without text may be thin, and bends what is behind it slightly at its edges.
   - Reference: E and F in [soft-clay-glass.html](../design-explorations/2026-12-17-soft-clay-glass.html).
3. **Timeline**: what is due is shown on a vertical timeline with a "now" marker. Announcements, grades and new material may be plain lists, each in its own panel. Where kinds of item share one timeline, they differ by their icon and a word. The timeline keeps its own line.
4. **Outlined cards**: entry points and summaries are cards with an icon, a bold title and a one-line description, a thin border and 12–16 px corners; on hover they brighten slightly, and one larger card may carry a small playful motion.
5. **Faint texture**: the base carries a very faint pattern of small marks (dots or tiny study symbols, not pictures), visible only on empty space; it never sits behind text without a panel.
6. **Type**: a geometric sans such as Inter, with heavy bold headings.
7. **No dirt**: no faint divider lines between rows or parts; space separates them. No arrow sign on links that leave Unidock: the words say it ("Open on Moodle"), and a screen reader also hears "opens in a new tab".

### Icons

Drawn by hand in the manner of Van Gogh's reed-pen sketches: ink strokes of uneven width, and one loose sweep of paint. They are our own drawings, not copies of a work.

- Each kind of item has its own: assignment, quiz, Ed lesson, exam, recording, PDF, data file, picture, page, link, folder, tool, reading list, announcement and unit. Buttons such as search, sync, add, play, tick, back and next have one in the same hand.
- They stand at the left of every row that names an item: on Today, Deadlines, Announcements, the unit page and in search results. They are left out of the side panel's menu, Settings, Student support, Manage units and the list of done items.
- State shows in the drawing too: overdue in red ink, done or handed in as a grey tick, a read announcement as an open grey letter. "Now" is a small sun by day and a star at night.
- Small ones have fewer strokes. The large one in "Next" on Deadlines has full shading.
- An icon never stands alone: the kind and the state are also in words, and screen readers skip the drawing.

### Unidock's own icon

A sailing boat drawn with an ink brush in three strokes: the sail, the hull, which runs dry at the stern, and one line of water. Black ink (`#1d1f24`) on a white rounded square, no colour and no grey. A dock is where a boat comes in; the name is uni and dock.

- It stands in the browser's toolbar, on the extensions page and beside the name on the first pages.
- Two drawings: the full one from 48 px up, and one with only sail and hull, drawn heavier, for 32 and 16 px.
- The white square keeps it visible on light and dark toolbars. It is the same by day and by night.
- The number of the badge covers its lower right corner; sail and bow stay clear.
- The strokes are our own drawing.

### Side panel

One frosted panel at the far left, the same on every screen after setup, in two parts:

- **Source rail**, far left: one round icon per connected source (Moodle, Ed, Echo360) with its name below.
  - A small mark on the icon shows the sign-in state (P-10) by shape as well as colour, with words on hover. A source that needs signing in also says "Sign in" under its name.
  - A dashed circle with "+" connects a missing source.
  - At its foot: "Sync now" and when the data was last updated; while syncing "Updating…", without a connection "Offline".
- **Grouped menu**, beside it: search first (a magnifier, no words in the box), then:
  - All units: Today, Deadlines, Announcements.
  - This semester: one entry per unit, code first, then its name; last, Manage units (P-18).
  - Without a heading, at the bottom: Student support (P-24) and Settings.
- The current page is marked by a filled, outlined shape and bold text, not by colour alone.
- Cost: about 250 px of width on every screen. In a 1280 px window some titles wrap, and long unit names are cut with an ellipsis; the unit code always shows in full.

### Press feel

- When pressed, the piece shrinks to 97% and comes back to full size on release, 0.28 seconds each way, with almost no overshoot (about 0.1%). The mock uses `cubic-bezier(.3,1.3,.5,1)`.
- It applies to everything that can be clicked: rows, cards, buttons, menu entries and source icons. The pressed piece moves as a whole; the panel that holds it stays still and nothing around it shifts.
- Mouse and keyboard feel the same, and a quick click still shows the whole movement.
- With the system "reduce motion" setting on, nothing changes size: the pressed piece gets an outline instead, and all other movement stops too.

### Folding lists

A folder's files, a lesson's videos, the quizzes of a grade and the list of done items open and close in one movement: height, space and fade together, 0.28 seconds to open and 0.24 to close, starting at once. A second press half way turns back from where it is. With "reduce motion" on they change without movement.

### Light and dark

Light and dark follow the time of day: light clay by day, a dark mode by night (deep navy base about `#0f1222`, slate panels about `#21263c`, smoked glass, lavender accent about `#a585f0`, light text). Default switch times are 07:00 and 19:00 local time (INFERRED; tune in the design system step). The change fades in slowly and never during an action. Settings offer Auto by time (default), Light and Dark; a manual choice wins. Both modes keep the guards below and are defined fully in the design system step.

### Guards

- Glass: text never sits on thin glass; panels holding text stay opaque enough for AA contrast; with the system "reduce transparency" setting on, panels fall back to solid clay.
- Accessibility (P-08). Shadows alone make edges too faint, the known weak point of soft interfaces, so:
  - all text keeps WCAG 2.2 AA contrast; secondary text is no lighter than `#5d6579` by day;
  - every control (buttons, inputs, toggles, tabs) also has a visible edge or fill with at least 3:1 non-text contrast, and pressed or selected states change shape or text, not just shadow depth;
  - every focusable element has a clear focus ring;
  - status stays in words ("Tomorrow", "Unread"); the red is extra.

**P-25 Nothing is underlined** — *owner, 2026-12-29: "全都不要下划线，区分能点还是不能点有很多其它方法"*

- Adds to P-11. It holds for every screen and state, links in a text included. The mock of all screens still draws some underlines; they are not taken over.
- How it is held: the screen tests refuse an underline in every state.

## Why

- Style: the owner's pick after four rounds (24 options), plus the owner's additions (glass, timeline); calm, tactile and clean.
- Side panel: the units are always in view and one click away, and a source that needs signing in shows at the top. With a top menu a unit takes two clicks, and in the fullest week the small window shows one announcement fewer; the deadlines on screen are the same.
- Icons: the kind of an item is seen before its title is read, and the hand-drawn look is Unidock's own.
- Unidock's icon: the owner's pick from sixteen drawings in three rounds; few and heavy strokes stay readable at 16 px. A boat alone does not say "study"; the owner was told so before choosing.
- Press feel: a press answers at once without the page seeming to bounce.

## Rejected

- Style directions 1, 2, 10, 11, 16, 19, 22–25, 27 and all earlier-removed ones; direction 4 survives only as the timeline.
- From Soundiiz: its music-note texture, its dark-by-default look, and its size: the two parts here are one narrower panel.
- A top menu with the units folded into it: units are out of sight.
- One column with the sources at the bottom: small, and easy to miss when one needs signing in.
- Icons: thin line icons in one weight, flat round badges, and pen sketches without colour (owner: "还是觉得这个图标有点难看", "墨线加一笔颜色").
- For Unidock's own icon: flat shapes in colour (owner: "感觉不好看"); ink with golden paint (owner: "好丑，不要有颜色"); in ink alone also a letter U, an open book, a chair, a beached boat and a sun over waves.
- Press feel: 95% with a clear spring (too bouncy for the owner), and 98% with no spring.

## Hard gates

Touches H-06 only; the record is in [product v4](../2026-12-25-product-v4.md).

Measured on the mock of all screens, 2026-12-24: 170 page states, each in light and dark and at two window sizes (1440 × 860 and 1280 × 720).

| What | Lowest by day | Lowest at night | Needed |
|---|---|---|---|
| Text contrast | 4.75 | 5.02 | 4.5 |
| Control edges | 3.31 | 3.70 | 3 |
| Focus ring | 4.59 | 5.69 | 3 |
| Icon ink on its paint | 5.2 | 4.8 | 3 |

The states changed or added in the mock of 2026-12-25 (the first page, Connect, Settings, the viewer, Today and Deadlines with a page that is not a unit) were measured again for text only, at 1440 px, day and night: lowest 5.02, without counting gradients. "Skip this video" was used by keyboard in Chrome. Their control edges were not measured again; they use the same button styles.

- Every control was reached with Tab in the same states; the two time-zone choices in Settings are one stop, and the arrow keys move between them.
- No text or box ran out of its frame.
- Not tried: a screen reader, zoom to 200%, windows narrower than 800 px, the interface in Chinese, and real students.

## Revisit when

- Real screens show that soft edges hurt scanning of long lists (S-04, S-06), even with the guards.
- At 200% zoom or in Chinese, text no longer fits.
- The side panel crowds a screen's content, or a student has more units than fit in a small window.
- Students find the press slow or distracting.
