# Visual style decision (P-11)

> Superseded by [visual style v2](2026-12-23-visual-style.md) (UD-10, 2026-12-23).

- Date: 2026-12-17 · State: **approved** by the owner 2026-12-17 · Belongs to: [product v1](../2026-12-17-product-v1.md)
- Moved here unchanged from product v1 on 2026-12-19 (UD-04), so that design can change without touching the product decisions. P-08, the accessibility floor, stays in product v1 and binds this document.

**P-11 Visual style: Soft clay + Apple-style glass, with a timeline, plus Soundiiz touches** — *owner, 2026-12-17: "26 软陶", then "还想有timeline，还有这个软陶风格也可以参考apple的玻璃板设计"; "我们只决定风格"; later "再参照一下这个网站的风格" (soundiiz.com/webapp/home), keeping its source rail, outlined tool cards and faint texture; light or dark: "随着时间变化吧"*
- Scope: this decides the **style only**. Layout (sidebar or top bar, which panels go where) is not decided; it belongs to the later design step.
- Style, three parts:
  1. **Soft clay base**: the interface is one soft, light grey material (about `#e8ebf1`); small elements such as counters, chips and small buttons are pressed into it or rise out of it with paired light/dark shadows. Rounded corners, a clean system sans-serif, one muted red for urgent items.
  2. **Apple-style glass layer**: main panels are translucent, blurred glass with a bright top edge and a soft highlight, floating over the clay base and a faint colour glow, in the spirit of Apple's glass design (style reference, not a copy of Apple's interface). The glass must read clearly (owner, 2026-12-17: "玻璃感不是很明显"): the background stays the clay base with its soft colour glow and faint texture (owner: "之前的背景别换呀"; no added colour shapes); the glass bends what is behind it slightly at its edges (refraction), has a bright rim lit from the top left, a soft specular highlight and a floating shadow. Small panels (source rail, cards) use thin glass; panels holding lists of text use frosted, more opaque glass. Reference: E and F in soft-clay-glass.html.
  3. **Timeline**: time-ordered content (what is due, what was announced, what is new) is shown on a vertical timeline with a "now" marker; item types differ by marker shape and a word (deadline, announcement, new material).
- Soundiiz touches (style reference: Soundiiz web app home, seen 2026-12-17; borrowed traits only, not its layout or brand):
  - **Source rail**: a narrow rail at the far left holds one round icon per connected source (Moodle, Ed, Echo360) with its name below; a small dot on the icon shows the sign-in state (P-10), always paired with words on hover and in the sign-in banner; a dashed circle with "+" connects a missing source. This is the one layout element decided here; the rest of the layout stays open.
  - **Outlined cards**: entry points and summaries are cards with an icon, a bold title and a one-line description, a thin border, 12–16 px corners; on hover they brighten slightly, and one larger card may carry a small playful motion. Motion stops when the system "reduce motion" setting is on.
  - **Faint texture**: the base carries a very faint pattern of small marks (dots or tiny study symbols, not pictures), visible only on empty space; it never sits behind text without a panel.
  - Type: a geometric sans such as Inter, with heavy bold headings.
- Style references (not layout decisions): direction 26 in [today-directions.html](../design-explorations/2026-12-17-today-directions.html); [soft-clay-glass.html](../design-explorations/2026-12-17-soft-clay-glass.html) shows the three parts together, its A/B/C layouts are examples only.
- Glass guard: text never sits on thin glass; panels holding text stay opaque enough for AA contrast; respect the system "reduce transparency" setting by falling back to solid clay panels.
- Accessibility guard (soft UI's known weak point, P-08): shadows alone make edges too faint, so
  - all text keeps WCAG 2.2 AA contrast; secondary text no lighter than the mockup's `#5d6579`;
  - every control (buttons, inputs, toggles, tabs) also gets a visible edge or fill with at least 3:1 non-text contrast, and pressed/selected states change shape or text, not just shadow depth;
  - a clear focus ring on every focusable element;
  - status stays in words ("Tomorrow", "Unread"), the red is extra.
- Light and dark follow the time of day: light clay by day, a Soundiiz-like dark mode by night (deep navy base about `#0f1222`, slate panels about `#21263c`, smoked glass, lavender accent about `#a585f0`, light text). Default switch times 07:00 and 19:00 local time (INFERRED; tune in the design system step). The change fades in slowly and never during an action. Settings offer Auto by time (default), Light and Dark; a manual choice wins. Both modes keep the accessibility guard below and are defined fully in the design system step.
- Why: owner's pick after four rounds (24 options), plus the owner's additions (glass, timeline); calm, tactile and clean, in line with the owner's other keeps (soft, quiet styles).
- Rejected: the other directions (1, 2, 10, 11, 16, 19, 22–25, 27 and all earlier-removed ones); direction 4 survives only as the timeline element. From Soundiiz: its grouped sidebar menu (not chosen by the owner), its music-note texture and its dark-by-default look (the owner chose time-based light/dark instead).
- Revisit when: real screens show the soft edges hurt scanning of long lists (S-04, S-06), even with the guard above.
