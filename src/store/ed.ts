import { isFeedWaiting } from '../core/announcements';
import { suddenlyEmpty } from '../core/deadlines';
import { BELIEVE_EMPTY } from '../core/jobs';
import type { SyncOutcome } from '../core/reading';
import type { Renewal, SyncState } from '../core/schedule';
import type { PointInTime } from '../core/time';
import {
  byUnit,
  type EdCourse,
  edUnit,
  type Group,
  joinMoves,
  matches,
  moodleUnit,
  type UnitKey,
} from '../core/units';
import {
  type Database,
  defined,
  type EdState,
  edState,
  isSomebodyElse,
  siteState,
} from './database';
import { readMoves } from './moodle';
import { moveUnit } from './units';

export const readEdState = edState;

/** For the same rule as Moodle's: when to read without a press. */
export async function readEdSyncState(database: Database): Promise<SyncState> {
  const [{ lastTry, lastRead: at }, courses, feeds, moves] = await Promise.all([
    edState(database),
    database.courses.toArray(),
    database.feeds.toArray(),
    readMoves(database),
  ]);
  const feedOf = new Map(feeds.map((feed) => [feed.id, feed]));
  return defined({
    lastTry,
    lastRead: at === undefined ? undefined : { at, from: at, until: at },
    waiting: courses.some((course) =>
      isFeedWaiting(course, feedOf.get(edUnit(course.id)), moves),
    ),
  });
}

/**
 * Saves all courses, or nothing. A course that is no longer listed is not
 * removed, only marked. The read of Ed goes on with the announcements, so "last read" is
 * written only by `endEdRead`.
 */
export function saveCourses(
  database: Database,
  {
    accountId,
    courses,
    at,
  }: Readonly<{
    accountId: number;
    courses: readonly EdCourse[];
    at: PointInTime;
  }>,
): Promise<SyncOutcome> {
  return database.transaction(
    'rw',
    [database.sites, database.courses],
    async (): Promise<SyncOutcome> => {
      const state = await edState(database);
      if (isSomebodyElse(state, accountId, await siteState(database))) {
        await database.sites.put({
          ...state,
          otherAccount: state.accountId !== undefined,
          lastTry: { at, outcome: 'otherAccount' },
        });
        return 'otherAccount';
      }
      const emptySince = suddenlyEmpty(
        await database.courses.count(),
        courses.length,
      )
        ? (state.emptySince ?? at)
        : undefined;
      const doubted =
        emptySince !== undefined && at - emptySince < BELIEVE_EMPTY;
      const outcome = doubted ? 'changed' : 'done';
      if (!doubted)
        await database.courses.toCollection().modify({ unlisted: true });
      // Each is written whole, which takes the mark away again.
      await database.courses.bulkPut([...courses]);
      await database.sites.put(
        defined({
          ...state,
          accountId,
          otherAccount: false,
          lastTry: { at, outcome },
          emptySince: doubted ? emptySince : undefined,
        }),
      );
      return outcome;
    },
  );
}

/**
 * Ends a read of Ed in which everything was read. With a lasting sign-in, an
 * earlier try to renew it no longer counts as failed.
 */
export function endEdRead(
  database: Database,
  at: PointInTime,
  lasting: boolean,
): Promise<void> {
  return database.transaction('rw', database.sites, async () => {
    const { renewal, ...state } = await edState(database);
    await database.sites.put({
      ...state,
      ...(renewal && {
        renewal: { ...renewal, failed: renewal.failed && !lasting },
      }),
      lastTry: { at, outcome: 'done' },
      lastRead: at,
    });
  });
}

/** Notes a try to renew the sign-in, or takes the note back. */
export function noteRenewal(
  database: Database,
  renewal: Renewal | undefined,
): Promise<void> {
  return database.transaction('rw', database.sites, async () => {
    const { renewal: _, ...state } = await edState(database);
    const next: EdState = renewal ? { ...state, renewal } : state;
    await database.sites.put(next);
  });
}

/** Notes why Ed could not be read. Saved data stays. */
export function noteEdFailure(
  database: Database,
  outcome: Exclude<SyncOutcome, 'done'>,
  at: PointInTime,
): Promise<void> {
  return database.transaction('rw', database.sites, async () => {
    const state = await edState(database);
    await database.sites.put({ ...state, lastTry: { at, outcome } });
  });
}

/**
 * Moves a unit of either site, because the student pressed the button (A-15).
 * One that is on both sites is moved on both, so that it keeps its group if the
 * two are ever told apart (P-03).
 */
export function moveAnyUnit(
  database: Database,
  id: UnitKey,
  to: Group,
  at: PointInTime,
): Promise<void> {
  const { units, moves, courses } = database;
  return database.transaction('rw', [units, moves, courses], async () => {
    const [onMoodle, onEd, moved] = await Promise.all([
      units.toArray(),
      courses.toArray(),
      moves.toArray(),
    ]);
    const pair = [...matches(onMoodle, onEd)].find(
      ([unit, course]) => moodleUnit(unit) === id || edUnit(course.id) === id,
    );
    const course = pair?.[1] ?? onEd.find((one) => edUnit(one.id) === id);
    if (!course) return moveUnit(database, id, to, at);
    const now = joinMoves(byUnit(moved), onMoodle, onEd).get(id)?.to;
    if ((now ?? 'semester') === to) return;
    if (pair) await moveUnit(database, moodleUnit(pair[0]), to, at);
    await moves.put({ id: edUnit(course.id), to, at });
  });
}
