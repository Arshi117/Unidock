import { liveQuery } from 'dexie';
import {
  type Announcements,
  ageProved,
  type Elsewhere,
  type Feed,
  type Found,
  greatestUnreadAge,
  listAnnouncements,
  type SavedAnnouncement,
  toKeep,
} from '../core/announcements';
import { suddenlyEmpty } from '../core/deadlines';
import { BELIEVE_EMPTY } from '../core/jobs';
import type { PointInTime } from '../core/time';
import type { UnitKey } from '../core/units';
import {
  type Database,
  defined,
  edState,
  openDatabase,
  siteState,
} from './database';
import { readMoves } from './moodle';

/**
 * Saves what was found in one course or unit. Nothing is ever removed: what is no
 * longer listed keeps its old `seenAt`, which marks it. True when the list was
 * read to its end and can be believed.
 */
export function saveAnnouncements(
  database: Database,
  {
    unit,
    announcements: found,
    complete,
    at,
  }: Readonly<{
    unit: UnitKey;
    announcements: readonly Found[];
    complete: boolean;
    at: PointInTime;
  }>,
): Promise<boolean> {
  const { announcements, feeds } = database;
  return database.transaction('rw', [announcements, feeds], async () => {
    const feed = await feedOf(database, unit, at);
    const saved = new Map(
      (await announcements.where({ unit }).toArray()).map((one) => [
        one.id,
        one,
      ]),
    );
    const emptySince = suddenlyEmpty(saved.size, found.length)
      ? (feed.emptySince ?? at)
      : undefined;
    const believed =
      complete &&
      (emptySince === undefined || at - emptySince >= BELIEVE_EMPTY);
    const onMoodle = unit.startsWith('moodle:');
    const ages = [
      feed.unreadAge ?? 0,
      (onMoodle ? greatestUnreadAge(found, at) : undefined) ?? 0,
    ];
    const next: Feed = defined({
      ...feed,
      emptySince,
      unreadAge: Math.max(...ages) || undefined,
      readAt: believed ? at : feed.readAt,
      ...(believed ? { failedAt: undefined, elsewhere: undefined } : {}),
    });
    await feeds.put(next);
    // What one unit proves about the age holds for all of Moodle (D-10).
    const proved = onMoodle ? ageProved(await feeds.toArray()) : undefined;
    await announcements.bulkPut(
      found.map((one) => toKeep(one, saved.get(one.id), feed, at, proved)),
    );
    return believed;
  });
}

const feedOf = async (
  { feeds }: Database,
  unit: UnitKey,
  at: PointInTime,
): Promise<Feed> => (await feeds.get(unit)) ?? { id: unit, firstAt: at };

/** What is known of a unit before its list is read again. */
export async function readFeed(
  { announcements, feeds }: Database,
  unit: UnitKey,
): Promise<{
  saved: SavedAnnouncement[];
  otherForums: readonly number[];
}> {
  const [saved, feed] = await Promise.all([
    announcements.where({ unit }).toArray(),
    feeds.get(unit),
  ]);
  return { saved, otherForums: feed?.otherForums ?? [] };
}

/**
 * Notes that the announcements of a unit can only be read on Moodle. What was
 * read of them before stays. `otherForum` was opened and is none for
 * announcements; it is not opened again.
 */
export function saveElsewhere(
  database: Database,
  unit: UnitKey,
  { name, path }: Elsewhere,
  at: PointInTime,
  otherForum?: number,
): Promise<void> {
  return database.transaction('rw', database.feeds, async () => {
    const { failedAt: _, ...feed } = await feedOf(database, unit, at);
    await database.feeds.put({
      ...feed,
      elsewhere: { ...(name ? { name } : {}), path, at },
      ...(otherForum
        ? { otherForums: [...(feed.otherForums ?? []), otherForum] }
        : {}),
    });
  });
}

/**
 * What the page Announcements shows. Undefined before the first read of a
 * course, and while another account is signed in (P-17).
 */
export async function readAnnouncements(
  database: Database,
): Promise<Announcements | undefined> {
  const [moodle, ed] = await Promise.all([
    siteState(database),
    edState(database),
  ]);
  if (moodle.otherAccount || ed.otherAccount) return undefined;
  const feeds = await database.feeds.toArray();
  if (
    ed.lastRead === undefined &&
    !feeds.some(({ readAt, elsewhere }) => readAt ?? elsewhere)
  )
    return undefined;
  const [announcements, units, courses, moves] = await Promise.all([
    database.announcements.toArray(),
    database.units.toArray(),
    database.courses.toArray(),
    readMoves(database),
  ]);
  return listAnnouncements({
    announcements,
    feeds,
    units,
    courses,
    moves,
    last: moodle.lastRead,
  });
}

/** Calls `show` now and after every change. Gives back how to stop. */
export function watchAnnouncements(
  show: (announcements: Announcements | undefined) => void,
  fail: (error: unknown) => void,
): () => void {
  const opening = openDatabase();
  let stop = () => {};
  let left = false;
  opening.then((database) => {
    if (left) return;
    const watching = liveQuery(() =>
      database.transaction(
        'r',
        [
          database.announcements,
          database.feeds,
          database.units,
          database.courses,
          database.moves,
          database.sites,
        ],
        () => readAnnouncements(database),
      ),
    ).subscribe(show, fail);
    stop = () => watching.unsubscribe();
  }, fail);
  return () => {
    left = true;
    stop();
    opening.then(
      (database) => database.close(),
      () => {},
    );
  };
}
