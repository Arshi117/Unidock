import type { SavedUnit } from './deadlines';
import type { PointInTime } from './time';
import {
  type EdCourse,
  edUnit,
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

export type SavedAnnouncement = Announcement &
  Readonly<{
    /** Read only because it was old at the first sync. The site says unread. */
    byAge?: true;
    /** When a sync last found it. */
    seenAt: PointInTime;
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
}>;

/**
 * A course on Ed as it is saved. One that Ed no longer lists, as after the
 * student left it, stays with what was read, but is not asked for any more.
 */
export type SavedCourse = EdCourse & Readonly<{ unlisted?: true }>;

/** Where Monash's part of Ed keeps pictures and files. */
export const ED_FILES = 'https://static.au.edusercontent.com';

/** Older than this at the first sync: starts as read (P-06). */
const RECENT = 7 * 24 * 60 * 60 * 1000;

/** What to save of an announcement that was found, given what is saved of it. */
export function toKeep(
  found: Announcement,
  saved: SavedAnnouncement | undefined,
  feed: Pick<Feed, 'firstAt' | 'readAt'>,
  at: PointInTime,
): SavedAnnouncement {
  const byAge =
    !found.read &&
    (saved
      ? saved.byAge === true
      : feed.readAt === undefined && feed.firstAt - found.postedAt > RECENT);
  return {
    ...found,
    seenAt: at,
    ...(byAge ? { read: true, byAge } : {}),
  };
}

/** Whether a course has to be read since it was put into this semester. */
export const isFeedWaiting = (
  { id, unlisted }: SavedCourse,
  feed: Feed | undefined,
  moves: Moves,
) => {
  const move = moves.get(edUnit(id));
  if (unlisted || move?.to === 'completed') return false;
  return feed?.readAt === undefined || (move ? move.at >= feed.readAt : false);
};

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
}>;

/** The announcements of this semester's units, the newest first (S-05). */
export function listAnnouncements({
  announcements,
  feeds,
  units,
  courses,
  moves,
}: Readonly<{
  announcements: readonly SavedAnnouncement[];
  feeds: readonly Feed[];
  units: readonly SavedUnit[];
  courses: readonly SavedCourse[];
  moves: Moves;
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
  return {
    rows: announcements
      .flatMap(({ byAge: _, unit: key, seenAt, ...rest }) => {
        const unit = unitOf(key);
        if (!unit) return [];
        const readAt = feedOf.get(key)?.readAt;
        return {
          ...rest,
          site: key.startsWith('ed:') ? ('ed' as const) : ('moodle' as const),
          unit: unit.code,
          unitName: unit.name,
          gone: readAt !== undefined && seenAt < readAt,
        };
      })
      .sort((a, b) => b.postedAt - a.postedAt || a.id.localeCompare(b.id)),
    notRead: courses
      .filter((course) =>
        isFeedWaiting(course, feedOf.get(edUnit(course.id)), moves),
      )
      .map(({ id }) => unitOf(edUnit(id))?.code)
      .filter((code) => code !== undefined)
      .sort(),
  };
}
