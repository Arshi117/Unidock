import { type Piece, piecesOf, type SavedSection } from './material';
import type { SyncOutcome } from './reading';
import { type PointInTime, pointInTime } from './time';
import type { UnitKey } from './units';

/*
 * What holds for every video, whatever else changes:
 * 1. A tool of a unit is opened only when Moodle's own page says that it leads
 *    to Echo360. Of any other, only that is known (sync/recordings.test.ts).
 * 2. The address of a player is made here, from a checked number, never taken
 *    from a text or an answer (isLectureId; only pages/Player.tsx may, which
 *    scripts/check_layers.py holds).
 * 3. No player is loaded before the student's press (tests/screens).
 * 4. Of a lecture only its name, date and number are kept, no recording and
 *    nothing of how much was watched (connectors/echo360.test.ts).
 * 5. "No recordings" is said only when every tool and every list was read
 *    (videos.test.ts).
 * 6. After a sign-in to Echo360 that failed, no tab comes by itself again in
 *    the same browser session (sync/recordings.test.ts).
 */

/** One lecture as Echo360 lists it. */
export type Lecture = Readonly<{
  id: string;
  name: string;
  /** When it began. */
  at?: PointInTime;
  /** Listed, but there is nothing to watch yet. */
  isWaiting?: true;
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

/** Echo360 knows a lecture by letters, digits and a few signs. */
export const isLectureId = (value: unknown): value is string =>
  typeof value === 'string' && /^\w[\w.:-]{0,199}$/.test(value);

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
