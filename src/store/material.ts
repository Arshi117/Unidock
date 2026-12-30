import { liveQuery } from 'dexie';
import { type Announcements, listAnnouncements } from '../core/announcements';
import { type DeadlineLists, deadlineLists } from '../core/deadlines';
import type { Material } from '../core/material';
import {
  edUnit,
  findUnit,
  moodleUnit,
  thisSemester,
  type UnitKey,
} from '../core/units';
import {
  type Database,
  defined,
  edState,
  openDatabase,
  siteState,
} from './database';
import { readMoves } from './moodle';

/** What the page of one unit shows beside its name (S-06). */
export type UnitPage = Readonly<{
  /** Missing until it was read once; always for a unit that is only on Ed. */
  material?: Material;
  /** The same for its deadlines. */
  deadlines?: DeadlineLists;
  news: Announcements;
}>;

/** The numbers of a unit on the sites that it is on. */
export async function findSites(
  database: Database,
  key: UnitKey,
): Promise<Readonly<{ unitId?: number; courseId?: number }>> {
  const [units, courses] = await Promise.all([
    database.units.toArray(),
    database.courses.toArray(),
  ]);
  const { unit, course } = findUnit(key, units, courses) ?? {};
  return defined({ unitId: unit?.id, courseId: course?.id });
}

/**
 * All of one unit, also of a completed one: that is shown as it was when it was
 * last read, whatever was read of other units since. Undefined when there is no
 * such unit, and while another account is signed in (P-17).
 */
export async function readUnit(
  database: Database,
  key: UnitKey,
): Promise<UnitPage | undefined> {
  const [moodle, ed, units, courses, moves] = await Promise.all([
    siteState(database),
    edState(database),
    database.units.toArray(),
    database.courses.toArray(),
    readMoves(database),
  ]);
  if (moodle.otherAccount || ed.otherAccount) return undefined;
  const { unit, course } = findUnit(key, units, courses) ?? {};
  if (!unit && !course) return undefined;
  const keys = [
    ...(unit ? [moodleUnit(unit.id)] : []),
    ...(course ? [edUnit(course.id)] : []),
  ];
  const isOver = keys.some((one) => moves.get(one)?.to === 'completed');
  const here = isOver
    ? new Map([...moves].filter(([id]) => !keys.includes(id)))
    : moves;
  const last = moodle.lastRead && {
    ...moodle.lastRead,
    ...(isOver && unit?.lists ? { at: unit.lists.at } : {}),
  };

  const own = {
    units: unit ? [unit] : [],
    items: await database.items
      .filter((item) => item.unitId === unit?.id)
      .toArray(),
  };
  const ids = own.items.map(({ id }) => id);
  const [dates, ticks, material, announcements, feeds] = await Promise.all([
    database.dates.filter(({ itemId }) => ids.includes(itemId)).toArray(),
    database.ticks.bulkGet(ids),
    unit && database.material.get(moodleUnit(unit.id)),
    database.announcements.where('unit').anyOf(keys).toArray(),
    database.feeds.bulkGet(keys),
  ]);
  return {
    ...(material ? { material } : {}),
    ...(last && unit?.lists
      ? {
          deadlines: deadlineLists(
            thisSemester(
              {
                ...own,
                dates,
                ticks: ticks.filter((tick) => tick !== undefined),
                last,
                timeZone: moodle.timeZone ?? 'UTC',
              },
              here,
            ),
          ),
        }
      : {}),
    news: listAnnouncements({
      announcements,
      feeds: feeds.filter((feed) => feed !== undefined),
      units: own.units,
      courses: course ? [course] : [],
      moves: here,
      last,
    }),
  };
}

/** Calls `show` now and after every change. Gives back how to stop. */
export function watchUnit(
  key: UnitKey,
  show: (page: UnitPage | undefined) => void,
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
          database.units,
          database.items,
          database.dates,
          database.sites,
          database.moves,
          database.ticks,
          database.courses,
          database.announcements,
          database.feeds,
          database.material,
        ],
        () => readUnit(database, key),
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
