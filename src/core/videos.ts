import {
  type EdShelf,
  hasAnything,
  isBetween,
  type Piece,
  type Place,
  piecesOf,
  type SavedLesson,
  type SavedPiece,
  type SavedSection,
  type Shelf,
  type Slide,
} from './material';
import type { SyncOutcome } from './reading';
import { type PointInTime, pointInTime } from './time';
import type { UnitKey } from './units';

/*
 * What holds for every video, whatever else changes:
 * 1. A tool of a unit is opened only when Moodle's own page says that it leads
 *    to Echo360. Of any other, only that is known (sync/recordings.test.ts).
 * 2. The address of a player is made here, from a checked number, never taken
 *    from a text or an answer (university/players.test.ts; only pages/Player.tsx
 *    may make a frame for it, which scripts/check_layers.py holds).
 * 3. No player is loaded before the student's press (tests/screens).
 * 4. Of a lecture only its name, date and number are kept, and where its picture
 *    lies, no recording, no picture and nothing of how much was watched
 *    (connectors/echo360.test.ts).
 * 5. "No videos" is said only when every tool, list, page and lesson was read
 *    (videos.test.ts).
 * 6. After a sign-in to Echo360 that failed, no tab comes by itself again in
 *    the same browser session (sync/recordings.test.ts).
 * 7. The address of a picture is made here too, and names one of three places
 *    (university/players.test.ts; the content policy in wxt.config.ts). The
 *    site is not told on which page it stands (tests/screens).
 */

/** One lecture as Echo360 lists it. */
export type Lecture = Readonly<{
  id: string;
  name: string;
  /** When it began. */
  at?: PointInTime;
  /** Listed, but there is nothing to watch yet. */
  isWaiting?: true;
  /** Where its picture lies on Echo360. */
  picture?: string;
}>;

export type LecturesFound = Readonly<{
  lectures: readonly Lecture[];
  /** False when the list holds something that Unidock does not know. */
  isWhole: boolean;
}>;

/** What is known of one tool in a unit on Moodle. */
export type SavedTool = Readonly<{
  id: Piece['id'];
  unit: UnitKey;
  isEcho: boolean;
  /** The last visit to its list on Echo360. */
  lastTry?: Readonly<{ at: PointInTime; outcome: SyncOutcome }>;
  /** Echo360's number of the list it leads to. */
  section?: string;
  /** Both are missing until the list was read once. */
  lectures?: readonly Lecture[];
  readAt?: PointInTime;
  /** The list held something else too. */
  isCut?: true;
  /** Since when a list that had lectures comes back empty (P-21). */
  emptySince?: PointInTime;
}>;

/** A list that stays empty for this long is believed, as in material.ts. */
const BELIEVE_EMPTY = 24 * 60 * 60 * 1000;

/** What to keep after a list was read. An empty one is not believed at once. */
export function lecturesToKeep(
  saved: SavedTool,
  section: string,
  { lectures, isWhole }: LecturesFound,
  at: PointInTime,
): { tool: SavedTool; isBelieved: boolean } {
  if (lectures.length === 0 && saved.lectures?.length) {
    const emptySince = saved.emptySince ?? at;
    if (at - emptySince < BELIEVE_EMPTY)
      return { tool: { ...saved, section, emptySince }, isBelieved: false };
  }
  const { id, unit, isEcho } = saved;
  return {
    tool: {
      id,
      unit,
      isEcho,
      section,
      lectures,
      readAt: at,
      ...(isWhole ? {} : { isCut: true }),
    },
    isBelieved: true,
  };
}

/** The tools of a unit that are open to the student. */
export const toolsIn = (sections: readonly SavedSection[]) =>
  piecesOf(sections).filter(
    ({ module, open, gone }) => module === 'lti' && open && !gone,
  );

export type Recordings = Readonly<{
  /** The newest first, then those that cannot be watched yet. */
  lectures: readonly Lecture[];
  /** The links on Moodle that lead to them. */
  links: readonly Pick<Piece, 'id' | 'name'>[];
  /** Tools and lists that were never read. */
  notRead: readonly Pick<Piece, 'id' | 'name'>[];
  /** Echo360 lists something that is not among them. */
  isCut: boolean;
  /** When the oldest of the lists was read. */
  readAt?: PointInTime;
}>;

/**
 * The recordings of one unit. Undefined while nobody knows which tools it has.
 */
export function recordingsOf(
  sections: readonly SavedSection[] | undefined,
  saved: readonly SavedTool[],
): Recordings | undefined {
  if (!sections) return undefined;
  const known = new Map(saved.map((tool) => [tool.id, tool]));
  const tools = toolsIn(sections);
  const links = tools.filter(({ id }) => known.get(id)?.isEcho);
  const lists = links.flatMap(({ id }) => known.get(id) ?? []);
  // Two links of a unit may lead to the same list.
  const lectures = new Map(
    lists.flatMap((list) => list.lectures ?? []).map((one) => [one.id, one]),
  );
  const readAt = lists.flatMap((list) => list.readAt ?? []);
  return {
    lectures: [...lectures.values()].toSorted(
      (a, b) =>
        Number(a.isWaiting ?? false) - Number(b.isWaiting ?? false) ||
        (b.at ?? 0) - (a.at ?? 0),
    ),
    links,
    notRead: tools.filter(({ id }) => {
      const tool = known.get(id);
      return !tool || (tool.isEcho && tool.readAt === undefined);
    }),
    isCut: lists.some((list) => list.isCut),
    ...(readAt.length > 0 ? { readAt: pointInTime(Math.min(...readAt)) } : {}),
  };
}

/** How Echo360 stands beside Moodle and Ed: by the last visit to it. */
export type EchoOverview = Readonly<{
  lastTry: NonNullable<SavedTool['lastTry']>;
  lastRead?: PointInTime;
  /** The link on Moodle that leads there and signs in. */
  link: Piece['id'];
}>;

/** Undefined until some unit was asked for its recordings. */
export function echoOf(tools: readonly SavedTool[]): EchoOverview | undefined {
  const visits = tools.flatMap(({ id, isEcho, lastTry }) =>
    isEcho && lastTry ? { link: id, lastTry } : [],
  );
  const last = visits.toSorted((a, b) => b.lastTry.at - a.lastTry.at)[0];
  const read = tools.flatMap(({ readAt }) => readAt ?? []);
  return (
    last && {
      ...last,
      ...(read.length > 0 ? { lastRead: pointInTime(Math.max(...read)) } : {}),
    }
  );
}

/** The names of the texts in which a video may stand, one for each text. */
export const textNames = {
  section: (week: number, section: number) => `week-${week}-${section}`,
  /** What the page of its week shows of an item. */
  part: (id: Piece['id']) => `part-${id}`,
  page: (id: Piece['id']) => `page-${id}`,
  slide: (id: number) => `slide-${id}`,
};

/** One saved text with the place where Unidock shows it. */
export type Source = Readonly<{
  id: string;
  /** Of the section, the item or the slide it belongs to. Can be empty. */
  title: string;
  html?: string | undefined;
  /** Of a slide that is itself a video. */
  address?: string | undefined;
  /** What the video is called then. */
  name?: string;
  on:
    | Readonly<{ place: Place }>
    | Readonly<{ piece: SavedPiece }>
    | Readonly<{ lesson: SavedLesson; slide: Slide; n: number; all: number }>;
}>;

export const slideSource = (slide: Slide) => ({
  id: textNames.slide(slide.id),
  title: slide.name,
  html: slide.html,
  address: slide.video,
  name: slide.name,
});

/**
 * All saved texts of a unit in which a video may stand, in the order of its
 * materials, and how many pages and lessons are missing among them. Nothing is
 * asked of a site for this.
 */
export function sourcesOf(
  places: readonly Place[],
  shelf: Shelf | undefined,
  ed: EdShelf | undefined,
): Readonly<{ sources: readonly Source[]; notRead: number }> {
  const sources: Source[] = [];
  let notRead = 0;
  for (const place of places) {
    const { week, lessons } = place;
    const saved = week && shelf?.weeks.get(week.number);
    const sections = week?.sections.filter(hasAnything) ?? [];
    if (
      saved?.readAt === undefined &&
      sections.some(({ hasText, pieces }) => hasText || pieces.some(isBetween))
    )
      notRead++;
    for (const { number, title, pieces } of sections) {
      const id = textNames.section(week?.number ?? 0, number);
      sources.push({ id, title, html: saved?.texts[number], on: { place } });
      for (const piece of pieces) {
        const html = saved?.parts[piece.id]?.html;
        sources.push({
          id: textNames.part(piece.id),
          // The name of a text between the items is only its beginning.
          title: isBetween(piece) ? title : piece.name,
          html,
          on: { place },
        });
        if (piece.module !== 'page') continue;
        const text = shelf?.texts.get(piece.id);
        if (text?.html !== undefined)
          sources.push({
            id: textNames.page(piece.id),
            title: piece.name,
            html: text.html,
            on: { piece },
          });
        else if (piece.open && !piece.gone) notRead++;
      }
    }
    for (const lesson of lessons) {
      const kept = ed?.slides.get(lesson.id);
      // One that was saved without its sign waits to be read once more.
      if (
        lesson.open &&
        !lesson.gone &&
        (lesson.timed || kept?.readAt === undefined || kept.sign === undefined)
      )
        notRead++;
      const slides = lesson.timed ? [] : (kept?.slides ?? []);
      slides.forEach((slide, at) => {
        const on = { lesson, slide, n: at + 1, all: slides.length };
        sources.push({ ...slideSource(slide), on });
      });
    }
  }
  return {
    sources: sources.filter(({ html, address }) => html || address),
    notRead,
  };
}
