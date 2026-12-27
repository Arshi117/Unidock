import { liveQuery } from 'dexie';
import {
  type Announcement,
  type Announcements,
  type Feed,
  listAnnouncements,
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
 * Saves what was found in one course. Nothing is ever removed: what is no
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
    announcements: readonly Announcement[];
    complete: boolean;
    at: PointInTime;
  }>,
): Promise<boolean> {
  const { announcements, feeds } = database;
  return database.transaction('rw', [announcements, feeds], async () => {
    const feed: Feed = (await feeds.get(unit)) ?? { id: unit, firstAt: at };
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
    await announcements.bulkPut(
      found.map((one) => toKeep(one, saved.get(one.id), feed, at)),
    );
    await feeds.put(
      defined({ ...feed, emptySince, readAt: believed ? at : feed.readAt }),
    );
    return believed;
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
  if (ed.lastRead === undefined && !feeds.some(({ readAt }) => readAt))
    return undefined;
  const [announcements, units, courses, moves] = await Promise.all([
    database.announcements.toArray(),
    database.units.toArray(),
    database.courses.toArray(),
    readMoves(database),
  ]);
  return listAnnouncements({ announcements, feeds, units, courses, moves });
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
