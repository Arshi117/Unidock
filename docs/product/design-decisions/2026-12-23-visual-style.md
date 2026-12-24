---
type: product
status: superseded
superseded_by: 2026-12-24-visual-style.md
date: 2026-12-23
task: UD-10
scope: How Unidock looks and how a press feels (P-11), with the side panel every screen shares
topics: [style, glass, timeline, side-panel, motion]
supersedes: 2026-12-17-visual-style.md
---

# Visual style decision v2 (P-11)

- State: **approved** by the owner 2026-12-23 ("批准，写进去"), after seeing the draft. Belongs to: [product decisions v2](../2026-12-22-product-v2.md)
- Replaces the [visual style of 2026-12-17](2026-12-17-visual-style.md), approved that day. P-11 keeps its ID, and its text except the changes below. P-08, the accessibility floor, binds this document.
- Drawn in the [Today mock](../design-explorations/2026-12-23-today-mock.html) (made-up data).

## Changed since 2026-12-17

| # | Part | Before | Now | Why |
|---|---|---|---|---|
| 1 | Side panel | only the source rail was decided; a grouped sidebar menu was rejected | the source rail and a grouped menu sit side by side in one panel | owner, 2026-12-23: "用它，加风格", after seeing it drawn beside a top menu and a single column |
| 2 | Press feel | not decided | every clickable piece shrinks a little as a whole and comes back softly | owner, 2026-12-23: "用回弹弱", after trying three strengths |
| 3 | Timeline | due items, announcements and new material on a timeline | what is due is on a timeline; announcements, grades and new material may be plain lists | follows the picked Today layout: three kinds on one line felt messy together |
| 4 | Glass edges | glass bends what is behind it at its edges | only glass without text does; panels with text are frosted and have no such effect | follows the picked style: every panel on Today holds text, and its glass is drawn without it |

## Decision

**P-11 Visual style: soft clay and Apple-style glass, with a timeline, a grouped side panel and a soft press** — *owner, 2026-12-17: "26 软陶", then "还想有timeline，还有这个软陶风格也可以参考apple的玻璃板设计"; later "再参照一下这个网站的风格" (soundiiz.com/webapp/home), keeping its source rail, outlined tool cards and faint texture; light or dark: "随着时间变化吧". 2026-12-23: the side panel and the press feel, quoted above*

- Scope: the style, the side panel and the press feel. Which groups a screen shows and where they go is decided screen by screen on the mocks.

### Style

1. **Soft clay base**: the interface is one soft, light grey material (about `#e8ebf1`); small elements such as counters, chips and small buttons are pressed into it or rise out of it with paired light and dark shadows. Rounded corners, one muted red for urgent items.
2. **Apple-style glass layer**: main panels are translucent, blurred glass over the clay base and a faint colour glow, in the spirit of Apple's glass design (a style reference, not a copy of Apple's interface).
   - The glass must read clearly (owner, 2026-12-17: "玻璃感不是很明显"): a bright rim lit from the top left, a soft highlight and a floating shadow.
   - The background stays the clay base with its soft colour glow and faint texture (owner: "之前的背景别换呀"); no added colour shapes.
   - Panels that hold text, the side panel included, are frosted and more opaque. Glass without text may be thin, and bends what is behind it slightly at its edges.
   - Reference: E and F in [soft-clay-glass.html](../design-explorations/2026-12-17-soft-clay-glass.html).
3. **Timeline**: what is due is shown on a vertical timeline with a "now" marker. Announcements, grades and new material may be plain lists, each in its own panel. Where kinds of item share one timeline, they differ by marker shape and a word.
4. **Outlined cards**: entry points and summaries are cards with an icon, a bold title and a one-line description, a thin border and 12–16 px corners; on hover they brighten slightly, and one larger card may carry a small playful motion.
5. **Faint texture**: the base carries a very faint pattern of small marks (dots or tiny study symbols, not pictures), visible only on empty space; it never sits behind text without a panel.
6. **Type**: a geometric sans such as Inter, with heavy bold headings.

### Side panel

One frosted panel at the far left, the same on every screen after setup, in two parts:

- **Source rail**, far left: one round icon per connected source (Moodle, Ed, Echo360) with its name below.
  - A small mark on the icon shows the sign-in state (P-10) by shape as well as colour, with words on hover. A source that needs signing in also says "Sign in" under its name.
  - A dashed circle with "+" connects a missing source.
- **Grouped menu**, beside it: search first, then three groups, each with a small heading.
  - All units: Today, Deadlines, Announcements.
  - This semester: one entry per unit, code first, then its name; last, the completed units (P-18).
  - Tools: when the data was last updated, sync now, settings.
- The current page is marked by a filled, outlined shape and bold text, not by colour alone.
- Cost: about 250 px of width on every screen. In a 1280 px window some titles wrap, and long unit names are cut with an ellipsis; the unit code always shows in full.

### Press feel

- When pressed, the piece shrinks to 97% and comes back to full size on release, 0.28 seconds each way, with almost no overshoot (about 0.1%). The mock uses `cubic-bezier(.3,1.3,.5,1)`.
- It applies to everything that can be clicked: rows, cards, buttons, menu entries and source icons. The pressed piece moves as a whole; the panel that holds it stays still and nothing around it shifts.
- Mouse and keyboard feel the same, and a quick click still shows the whole movement.
- With the system "reduce motion" setting on, nothing changes size: the pressed piece gets an outline instead, and all other movement stops too.

### Light and dark

Light and dark follow the time of day: light clay by day, a dark mode by night (deep navy base about `#0f1222`, slate panels about `#21263c`, smoked glass, lavender accent about `#a585f0`, light text). Default switch times are 07:00 and 19:00 local time (INFERRED; tune in the design system step). The change fades in slowly and never during an action. Settings offer Auto by time (default), Light and Dark; a manual choice wins. Both modes keep the guards below and are defined fully in the design system step.

### Guards

- Glass: text never sits on thin glass; panels holding text stay opaque enough for AA contrast; with the system "reduce transparency" setting on, panels fall back to solid clay.
- Accessibility (P-08). Shadows alone make edges too faint, the known weak point of soft interfaces, so:
  - all text keeps WCAG 2.2 AA contrast; secondary text is no lighter than `#5d6579` by day;
  - every control (buttons, inputs, toggles, tabs) also has a visible edge or fill with at least 3:1 non-text contrast, and pressed or selected states change shape or text, not just shadow depth;
  - every focusable element has a clear focus ring;
  - status stays in words ("Tomorrow", "Unread"); the red is extra.

## Why

- Style: the owner's pick after four rounds (24 options), plus the owner's additions (glass, timeline); calm, tactile and clean.
- Side panel: the units are always in view and one click away, and a source that needs signing in shows at the top. With a top menu a unit takes two clicks, and in the fullest week the small window shows one announcement fewer; the deadlines on screen are the same.
- Press feel: a press answers at once without the page seeming to bounce.

## Rejected

- Style directions 1, 2, 10, 11, 16, 19, 22–25, 27 and all earlier-removed ones; direction 4 survives only as the timeline.
- From Soundiiz: its music-note texture, its dark-by-default look, and its size: the two parts here are one narrower panel.
- A top menu with the units folded into it: units are out of sight.
- One column with the sources at the bottom: small, and easy to miss when one needs signing in.
- Press feel: 95% with a clear spring (too bouncy for the owner), and 98% with no spring.

## Hard gates

Touches H-06 only, and the record in [product v2](../2026-12-22-product-v2.md) still holds: **unproven**. One screen has been measured, eight have not.

Measured on the Today mock, 2026-12-23, in light and dark, two window sizes and four content states:

| What | Lowest | Needed |
|---|---|---|
| Text contrast | 4.66 | 4.5 |
| Control edges | 3.28 | 3 |
| Focus ring | 5.05, except one spot | 3 |

- The one spot: with the first announcement open, the ring of "Mark all read" touches that row's edge and measures 1.44 to 1.54 against it.
- Every control was reached with Tab.
- Not tried: a screen reader, zoom to 200%, real students, and eight units together with a source signed out.

## Revisit when

- Real screens show that soft edges hurt scanning of long lists (S-04, S-06), even with the guards.
- The side panel crowds a screen's content, or a student has more units than fit in a small window.
- Students find the press slow or distracting.
