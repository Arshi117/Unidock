import type { LastRead, SavedUnit } from './deadlines';
import { clockTime, daysFrom, type PointInTime, weeksFrom } from './time';
import {
  type EdCourse,
  edUnit,
  isWaiting,
  type Moves,
  matches,
  moodleUnit,
  type Site,
  sortedUnits,
  type UnitKey,
} from './units';

/**
 * The staff announcements of this semester's units. What always holds:
 * - Showing one never marks it read (P-06). Read is what the site says, except
 *   for old ones at the first sync, and nothing of that is sent.
 * - Moodle also calls posts read that only grew old. That is not taken over
 *   (D-10).
 * - Only a list that was read to its end says that something is gone from the
 *   site, and what is gone stays, with a note (P-21).
 * - The text is kept as it came. Only `src/pages/Cleaned.tsx` shows it.
 */
export type Announcement = Readonly<{
  /** The site, with its number of the announcement. */
  id: `${Site}:${number}`;
  /** The course it was posted in. */
  unit: UnitKey;
  title: string;
  /** The text as HTML of the site's, not cleaned. */
  html: string;
  postedAt: PointInTime;
  /** Its own page on the site. */
  link: string;
  /** Whether the site counts it as read by this student. */
  read: boolean;
}>;

/** An announcement as a reader gives it back. */
export type Found = Omit<Announcement, 'read'> &
  Readonly<{
    /** What the site says. Missing where it keeps no read state (P-06). */
    read?: boolean;
    /** Moodle counts a post's age from its last change. */
    changedAt?: PointInTime;
    /** Its line in Moodle's list. The text is read again when that changes. */
    line?: string;
  }>;

export type SavedAnnouncement = Announcement &
  Pick<Found, 'changedAt' | 'line'> &
  Readonly<{
    /** Read only because it was old at the first sync. The site says unread. */
    byAge?: true;
    /** What Moodle said last, which `read` does not always take over. */
    there?: boolean;
    /** When a sync last found it. */
    seenAt: PointInTime;
  }>;

/** One line of Moodle's list of announcements. */
export type NewsLine = Readonly<{
  /** Moodle's number of the discussion. */
  id: number;
  /** Everything in the line that changes when the announcement does. */
  line: string;
}>;

/** Where the announcements of a unit stand on Moodle. */
export type Forum =
  | Readonly<{
      at: 'forum';
      id: number;
      /** Moodle keeps for this student what is read in it. */
      tracked: boolean;
    }>
  /** It is not opened, so a link stands in its place (P-14). */
  | (Readonly<{ at: 'elsewhere' }> & Elsewhere)
  | Readonly<{ at: 'nowhere' }>;

export type Elsewhere = Readonly<{
  /** Missing when it is not known which forum it is. */
  name?: string;
  path: string;
}>;

/** How the reading of one course's announcements stands. */
export type Feed = Readonly<{
  id: UnitKey;
  /** When it was read for the first time. */
  firstAt: PointInTime;
  /** When it was last read to its end. Until then it is the first sync. */
  readAt?: PointInTime;
  /** Since when a list that had announcements comes back empty (P-21). */
  emptySince?: PointInTime;
  /** The last try failed, and when that was. Only of Moodle. */
  failedAt?: PointInTime;
  /** The announcements can only be read on Moodle, as was seen at `at`. */
  elsewhere?: Elsewhere & Readonly<{ at: PointInTime }>;
  /** Forums that were opened once and are none for announcements. */
  otherForums?: readonly number[];
  /** The greatest age at which Moodle still called a post unread. */
  unreadAge?: number;
}>;

/**
 * A course on Ed as it is saved. One that Ed no longer lists, as after the
 * student left it, stays with what was read, but is not asked for any more.
 */
export type SavedCourse = EdCourse & Readonly<{ unlisted?: true }>;

/** Where Monash's part of Ed keeps pictures and files. */
export const ED_FILES = 'https://static.au.edusercontent.com';

const DAY = 24 * 60 * 60 * 1000;
/** Older than this at the first sync: starts as read (P-06). */
const RECENT = 7 * DAY;

/** How old an unread post of these is. Undefined when none is unread. */
export function greatestUnreadAge(
  found: readonly Found[],
  at: PointInTime,
): number | undefined {
  const ages = found
    .filter(({ read }) => read === false)
    .map(({ postedAt, changedAt = postedAt }) => at - changedAt);
  return ages.length > 0 ? Math.max(...ages) : undefined;
}

/**
 * Up to which age "read" on Moodle means that the student read it (D-10).
 * Moodle calls every post read that is older than a number of whole days. A
 * post that was still unread at the age of 2 days and 5 hours proves that this
 * number is 3 or more.
 */
export function ageProved(feeds: readonly Feed[]): number {
  const ages = feeds.flatMap(({ unreadAge }) => unreadAge ?? []);
  return ages.length > 0 ? (Math.floor(Math.max(...ages) / DAY) + 1) * DAY : 0;
}

/**
 * What to save of an announcement that was found, given what is saved of it.
 * `proved` is for Moodle only: Ed calls nothing read by its age.
 */
export function toKeep(
  { read: there, ...found }: Found,
  saved: SavedAnnouncement | undefined,
  feed: Pick<Feed, 'firstAt' | 'readAt'>,
  at: PointInTime,
  proved = Number.POSITIVE_INFINITY,
): SavedAnnouncement {
  const isFirst = feed.readAt === undefined;
  const wasOld = isFirst && feed.firstAt - found.postedAt > RECENT;
  const byAge = saved ? saved.byAge === true : wasOld;
  const age = at - (found.changedAt ?? found.postedAt);
  const read =
    there === undefined
      ? saved?.read === true && !byAge
      : there && (isFirst || saved?.read === true || age < proved);
  return {
    ...found,
    read: read || byAge,
    seenAt: at,
    ...(byAge && !read ? { byAge } : {}),
    ...(found.line !== undefined && there !== undefined ? { there } : {}),
  };
}

/** The lines whose text has to be read, and what is saved of the others. */
export function toRead(
  lines: readonly NewsLine[],
  saved: readonly SavedAnnouncement[],
): { open: NewsLine[]; known: Found[] } {
  const byId = new Map(saved.map((one) => [one.id, one]));
  const open: NewsLine[] = [];
  const known: Found[] = [];
  for (const line of lines) {
    const one = byId.get(`moodle:${line.id}`);
    if (one?.line !== line.line) {
      open.push(line);
      continue;
    }
    const { read: _, byAge: __, seenAt: ___, there, ...rest } = one;
    known.push({ ...rest, ...(there === undefined ? {} : { read: there }) });
  }
  return { open, known };
}

const isSettled = (id: UnitKey, feed: Feed | undefined, moves: Moves) => {
  const at = feed?.elsewhere?.at ?? feed?.readAt;
  const move = moves.get(id);
  return (
    move?.to === 'completed' || (at !== undefined && !(move && move.at >= at))
  );
};

/** Whether a course has to be read since it was put into this semester. */
export const isFeedWaiting = (
  { id, unlisted }: SavedCourse,
  feed: Feed | undefined,
  moves: Moves,
) => !unlisted && !isSettled(edUnit(id), feed, moves);

/**
 * The Moodle units whose announcements are read: with a unit code (D-08), in
 * this semester, and among those that Moodle listed last or that were moved
 * back since.
 */
export const unitsWithNews = (
  units: readonly SavedUnit[],
  moves: Moves,
  last: Pick<LastRead, 'at'> | undefined,
) =>
  units.filter(
    (unit) =>
      unit.code !== undefined &&
      last !== undefined &&
      moves.get(moodleUnit(unit.id))?.to !== 'completed' &&
      ((unit.lists !== undefined && unit.lists.at >= last.at) ||
        isWaiting(unit, moves, last)),
  );

/** The same as `isFeedWaiting`, for one of `unitsWithNews`. */
export const isNewsWaiting = (
  { id }: SavedUnit,
  feed: Feed | undefined,
  moves: Moves,
) => !isSettled(moodleUnit(id), feed, moves);

/** An announcement as it stands on the page. */
export type AnnouncementRow = Readonly<{
  id: Announcement['id'];
  site: Site;
  unit: string;
  unitName: string;
  title: string;
  html: string;
  postedAt: PointInTime;
  link: string;
  read: boolean;
  /** The last complete list no longer had it. */
  gone: boolean;
}>;

export type Announcements = Readonly<{
  rows: readonly AnnouncementRow[];
  /** Units whose list was not read to its end since they are here, by code. */
  notRead: readonly string[];
  /** Units on Moodle whose last try failed, whatever was read before (G-09). */
  failed: readonly Readonly<{ unit: string; path: string }>[];
  /** Nothing of the announcements on Moodle was ever read. */
  noneOnMoodle: boolean;
  /** Units whose announcements open on Moodle only (P-14). */
  elsewhere: readonly (Elsewhere & Readonly<{ unit: string }>)[];
}>;

/** The announcements of this semester's units, the newest first (S-05). */
export function listAnnouncements({
  announcements,
  feeds,
  units,
  courses,
  moves,
  last,
}: Readonly<{
  announcements: readonly SavedAnnouncement[];
  feeds: readonly Feed[];
  units: readonly SavedUnit[];
  courses: readonly SavedCourse[];
  moves: Moves;
  /** When the units on Moodle were last read. */
  last?: Pick<LastRead, 'at'> | undefined;
}>): Announcements {
  const shown = new Map(
    sortedUnits(units, moves, courses).semester.map((unit) => [unit.id, unit]),
  );
  // One that is on both sites stands under the name it has on Moodle.
  const onMoodle = new Map(
    [...matches(units, courses)].map(([id, course]) => [
      edUnit(course.id),
      moodleUnit(id),
    ]),
  );
  const unitOf = (id: UnitKey) => shown.get(onMoodle.get(id) ?? id);
  const feedOf = new Map(feeds.map((feed) => [feed.id, feed]));
  const withNews = unitsWithNews(units, moves, last);
  const waiting = [
    ...courses
      .filter((course) =>
        isFeedWaiting(course, feedOf.get(edUnit(course.id)), moves),
      )
      .map(({ id }) => edUnit(id)),
    ...withNews
      .filter((unit) =>
        isNewsWaiting(unit, feedOf.get(moodleUnit(unit.id)), moves),
      )
      .map(({ id }) => moodleUnit(id)),
  ];
  const failed = withNews.filter(
    ({ id }) => feedOf.get(moodleUnit(id))?.failedAt !== undefined,
  );
  const known = new Set(failed.map(({ id }) => moodleUnit(id)));
  return {
    failed: failed
      .map(({ id, code = '' }) => ({
        unit: code,
        path: `/course/view.php?id=${id}`,
      }))
      .sort((a, b) => a.unit.localeCompare(b.unit)),
    noneOnMoodle: withNews.every(({ id }) => {
      const feed = feedOf.get(moodleUnit(id));
      return (feed?.readAt ?? feed?.elsewhere) === undefined;
    }),
    rows: announcements
      .flatMap(({ unit: key, seenAt, ...one }) => {
        const unit = unitOf(key);
        if (!unit) return [];
        const readAt = feedOf.get(key)?.readAt;
        const { id, title, html, postedAt, link, read } = one;
        return {
          id,
          title,
          html,
          postedAt,
          link,
          read,
          site: key.startsWith('ed:') ? ('ed' as const) : ('moodle' as const),
          unit: unit.code,
          unitName: unit.name,
          gone: readAt !== undefined && seenAt < readAt,
        };
      })
      .sort((a, b) => b.postedAt - a.postedAt || a.id.localeCompare(b.id)),
    notRead: [
      ...new Set(
        waiting.flatMap((key) =>
          known.has(key) ? [] : (unitOf(key)?.code ?? []),
        ),
      ),
    ].sort(),
    elsewhere: withNews
      .flatMap(({ id, code = '' }) => {
        const found = feedOf.get(moodleUnit(id))?.elsewhere;
        if (!found) return [];
        const { at: _, ...way } = found;
        return { ...way, unit: code };
      })
      .sort((a, b) => a.unit.localeCompare(b.unit)),
  };
}

/** What the student wants to see of the announcements (S-05). */
export type NewsFilter = Readonly<{
  unit?: string | undefined;
  site?: Site | undefined;
  unreadOnly?: boolean;
}>;

/** `openId` stays although it is read by now, so that it does not vanish. */
export const filtered = (
  rows: readonly AnnouncementRow[],
  { unit, site, unreadOnly = false }: NewsFilter,
  openId?: string,
) =>
  rows.filter(
    (row) =>
      (unit === undefined || row.unit === unit) &&
      (site === undefined || row.site === site) &&
      (!unreadOnly || !row.read || row.id === openId),
  );

/** The units that have announcements, with how many. */
export function unitsOf(rows: readonly AnnouncementRow[]) {
  const units = new Map<string, { unit: string; name: string; n: number }>();
  for (const { unit, unitName } of rows) {
    const known = units.get(unit) ?? { unit, name: unitName, n: 0 };
    units.set(unit, { ...known, n: known.n + 1 });
  }
  return [...units.values()].sort((a, b) => a.unit.localeCompare(b.unit));
}

/** Each day of this week, then last week, then month by month. */
export type Days = Readonly<{
  kind: 'day' | 'lastWeek' | 'month';
  /** When the newest of them was posted. */
  at: PointInTime;
  rows: readonly AnnouncementRow[];
}>;

/** Puts what is sorted, newest first, under its days. */
export function inDays(
  rows: readonly AnnouncementRow[],
  now: PointInTime,
  zone: string,
): Days[] {
  const groups = new Map<string, Days & { rows: AnnouncementRow[] }>();
  for (const row of rows) {
    const at = row.postedAt;
    const day = daysFrom(now, at, zone);
    const week = weeksFrom(now, at, zone);
    const { year, month } = clockTime(at, zone);
    const kind =
      day >= -1 || week === 0 ? 'day' : week === -1 ? 'lastWeek' : 'month';
    const key =
      kind === 'day' ? day : kind === 'month' ? `${year}-${month}` : kind;
    const group = groups.get(String(key));
    if (group) group.rows.push(row);
    else groups.set(String(key), { kind, at, rows: [row] });
  }
  return [...groups.values()];
}
