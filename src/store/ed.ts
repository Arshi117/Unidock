import { suddenlyEmpty } from '../core/deadlines';
import { BELIEVE_EMPTY } from '../core/jobs';
import type { SyncOutcome } from '../core/reading';
import type { SyncState } from '../core/schedule';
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
  edState,
  isSomebodyElse,
  siteState,
} from './database';
import { moveUnit } from './units';

export const readEdState = edState;

/** For the same rule as Moodle's: when to read without a press. */
export async function readEdSyncState(database: Database): Promise<SyncState> {
  const { lastTry, lastRead: at } = await edState(database);
  return defined({
    lastTry,
    lastRead: at === undefined ? undefined : { at, from: at, until: at },
  });
}

/**
 * Ends a read of Ed by saving all courses, or nothing. A course that is no
 * longer listed is not removed.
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
      await database.courses.bulkPut([...courses]);
      await database.sites.put(
        defined({
          ...state,
          accountId,
          otherAccount: false,
          lastTry: { at, outcome },
          lastRead: doubted ? state.lastRead : at,
          emptySince: doubted ? emptySince : undefined,
        }),
      );
      return outcome;
    },
  );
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
