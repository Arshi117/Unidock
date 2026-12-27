import { liveQuery } from 'dexie';
import {
  changedDeadlines,
  type DeadlineLists,
  deadlineLists,
  type Item,
  type LastRead,
  type Saved,
  type SavedDate,
  type SavedItem,
  type SavedUnit,
  suddenlyEmpty,
  type UnreadUnit,
  unreadUnits,
} from '../core/deadlines';
import {
  BELIEVE_EMPTY,
  type Before,
  type Gathered,
  inCalendar,
  type Job,
  unitsWithWork,
  whatWasThere,
} from '../core/jobs';
import type { SyncOutcome } from '../core/reading';
import { isRunning, type SyncState } from '../core/schedule';
import type { PointInTime } from '../core/time';
import {
  byUnit,
  type Group,
  isWaiting,
  joinMoves,
  type Moves,
  type Site,
  type SortedUnit,
  sortedUnits,
  thisSemester,
  toSave,
  withoutCompleted,
} from '../core/units';
import {
  type Database,
  defined,
  edState,
  isSomebodyElse,
  type SiteState,
  siteState,
} from './database';

/**
 * Compares the account that is signed in with the one the data belongs to, and
 * hides or shows what is saved accordingly (P-17, invariant 7). True when the
 * data may be used for this account.
 */
export function checkAccount(
  database: Database,
  accountId: number,
): Promise<boolean> {
  return database.transaction('rw', database.sites, async () => {
    const state = await siteState(database);
    const other = isSomebodyElse(state, accountId, await edState(database));
    await database.sites.put({
      ...state,
      otherAccount: other && state.accountId !== undefined,
    });
    return !other;
  });
}

export type CompleteRead = Gathered &
  Readonly<{ accountId: number; timeZone?: string }>;

const NOT_RUNNING = { running: undefined };

/**
 * Ends the sync by saving all it found, or nothing. Nothing is ever removed: a
 * date that is no longer listed keeps its old `seenAt`, which marks it.
 */
export function saveRead(
  database: Database,
  { accountId, timeZone, read, ...found }: CompleteRead,
): Promise<SyncOutcome> {
  const { sites, jobs, moves, courses } = database;
  return database.transaction(
    'rw',
    [
      database.units,
      database.items,
      database.dates,
      sites,
      jobs,
      moves,
      courses,
    ],
    async (): Promise<SyncOutcome> => {
      const state = await siteState(database);
      await jobs.clear();
      if (isSomebodyElse(state, accountId, await edState(database))) {
        await sites.put(
          defined({
            ...state,
            ...NOT_RUNNING,
            otherAccount: state.accountId !== undefined,
            lastTry: { at: read.at, outcome: 'otherAccount' as const },
          }),
        );
        return 'otherAccount';
      }
      const sorted = await readMoves(database);
      const saved = await allRecords(database);
      const before = whatWasThere(
        withoutCompleted(saved, sorted),
        state.lastRead,
        read,
      );
      // Counted with what completed units have there: a calendar that names
      // only those was read, and is not empty.
      const isEmpty =
        suddenlyEmpty(
          before.inCalendar,
          found.dates.filter(inCalendar).length,
        ) ||
        suddenlyEmpty(
          before.asked,
          found.units.filter((unit) => unit.lists).length,
        );
      const emptySince = isEmpty ? (state.emptySince ?? read.at) : undefined;
      const cutOff =
        emptySince !== undefined && read.at - emptySince < BELIEVE_EMPTY;
      const outcome = cutOff ? 'changed' : 'done';
      if (!cutOff) {
        const { units, items, dates } = toSave(found, sorted, read.at);
        const old = await allSaved(database, state);
        const checked = doubtEmptyUnits(units, items, before.units);
        await database.units.bulkPut(checked);
        await database.items.bulkPut(
          keepWhatIsKnown(checked, items, saved.items).map((item) => ({
            ...item,
            seenAt: read.at,
          })),
        );
        await database.dates.bulkPut(
          dates.map((date) => ({ ...date, seenAt: read.at })),
        );
        const all = await allSaved(database, {
          lastRead: read,
          timeZone: timeZone ?? state.timeZone,
        });
        if (old && all)
          for (const [id, from] of changedDeadlines(old, all))
            await database.items.update(id, { changed: { from, at: read.at } });
      }
      await sites.put(
        defined({
          ...state,
          ...NOT_RUNNING,
          accountId,
          otherAccount: false,
          lastTry: { at: read.at, outcome },
          emptySince: cutOff ? emptySince : undefined,
          ...(cutOff ? {} : { lastRead: read }),
          ...(!cutOff && timeZone ? { timeZone } : {}),
        }),
      );
      return outcome;
    },
  );
}

/**
 * A unit that had assignments or quizzes and suddenly lists none counts as not
 * read (P-21). When the next sync finds none again, it is believed.
 */
function doubtEmptyUnits(
  units: readonly SavedUnit[],
  items: readonly Item[],
  before: ReadonlySet<number>,
): SavedUnit[] {
  const now = unitsWithWork(items);
  return units.map((unit) =>
    unit.lists && before.has(unit.id) && !now.has(unit.id)
      ? { ...unit, lists: { ...unit.lists, complete: false } }
      : unit,
  );
}

/**
 * A read says nothing about earlier dates, so what was noted of them is kept.
 * Where a unit was not read in full, what was handed in before stays so.
 */
function keepWhatIsKnown(
  units: readonly SavedUnit[],
  items: readonly Item[],
  saved: readonly SavedItem[],
): Omit<SavedItem, 'seenAt'>[] {
  const partly = new Set(
    units.filter((unit) => unit.lists?.complete === false).map(({ id }) => id),
  );
  const before = new Map(saved.map((item) => [item.id, item]));
  return items.map((item) => {
    const { changed, progress } = before.get(item.id) ?? {};
    return {
      ...item,
      ...(changed ? { changed } : {}),
      ...(!item.progress && progress && partly.has(item.unitId)
        ? { progress }
        : {}),
    };
  });
}

/** Ends a sync that did not get a complete read. Saved data stays. */
export function noteFailure(
  database: Database,
  outcome: Exclude<SyncOutcome, 'done'>,
  at: PointInTime,
): Promise<void> {
  return database.transaction(
    'rw',
    [database.sites, database.jobs],
    async () => {
      const state = await siteState(database);
      await database.jobs.clear();
      await database.sites.put(
        defined({ ...state, ...NOT_RUNNING, lastTry: { at, outcome } }),
      );
    },
  );
}

/**
 * The sync to go on with, or a new one from `now` when there is none or it is
 * too old to finish. Gives back when it began: the time its data is from.
 */
export function beginOrGoOn(
  database: Database,
  now: PointInTime,
): Promise<PointInTime> {
  return database.transaction(
    'rw',
    [database.sites, database.jobs],
    async () => {
      const state = await siteState(database);
      if (state.running !== undefined && isRunning(state, now))
        return state.running;
      await database.jobs.clear();
      const begun: SiteState = { ...state, running: now };
      await database.sites.put(begun);
      return now;
    },
  );
}

/** Forgets the sync under way after a fault in Unidock itself. */
export function dropRun(database: Database): Promise<void> {
  return database.transaction(
    'rw',
    [database.sites, database.jobs],
    async () => {
      await database.jobs.clear();
      const state = await siteState(database);
      await database.sites.put(defined({ ...state, ...NOT_RUNNING }));
    },
  );
}

export const readJobs = (database: Database): Promise<Job[]> =>
  database.jobs.toArray();
export const saveJobs = (database: Database, jobs: readonly Job[]) =>
  database.jobs.bulkPut([...jobs]);

export async function readSyncState(database: Database): Promise<SyncState> {
  const [state, units, moves] = await Promise.all([
    siteState(database),
    database.units.toArray(),
    readMoves(database),
  ]);
  const { lastRead } = state;
  if (!lastRead) return state;
  const waiting = units.some((unit) => isWaiting(unit, moves, lastRead));
  return { ...state, waiting };
}

/** What the student sorted (P-18), one group for a unit on both sites. */
export async function readMoves(database: Database): Promise<Moves> {
  const [moves, units, courses] = await Promise.all([
    database.moves.toArray(),
    database.units.toArray(),
    database.courses.toArray(),
  ]);
  return joinMoves(byUnit(moves), units, courses);
}

async function allRecords(database: Database): Promise<{
  units: SavedUnit[];
  items: SavedItem[];
  dates: SavedDate[];
}> {
  const [units, items, dates] = await Promise.all([
    database.units.toArray(),
    database.items.toArray(),
    database.dates.toArray(),
  ]);
  return { units, items, dates };
}

/** What the last complete sync had found, for the check after this one. */
export async function readBefore(
  database: Database,
  window: Pick<LastRead, 'from' | 'until'>,
): Promise<Before> {
  const [{ lastRead }, saved, moves] = await Promise.all([
    siteState(database),
    allRecords(database),
    readMoves(database),
  ]);
  return whatWasThere(withoutCompleted(saved, moves), lastRead, window);
}

/**
 * All that the rules for deadlines need, without completed units. Nothing
 * before the first read.
 */
async function allSaved(
  database: Database,
  {
    lastRead,
    timeZone,
  }: Partial<Record<'timeZone', string | undefined>> & {
    lastRead?: LastRead | undefined;
  },
): Promise<Saved | undefined> {
  if (!lastRead) return undefined;
  const [records, moves] = await Promise.all([
    allRecords(database),
    readMoves(database),
  ]);
  return thisSemester(
    { ...records, last: lastRead, timeZone: timeZone ?? 'UTC' },
    moves,
  );
}

/** How Ed stands beside Moodle: its own last try and last read (G-03). */
export type EdOverview = Readonly<{
  lastTry?: SyncState['lastTry'];
  /** Missing before the first read, and while the data is hidden. */
  lastRead?: PointInTime;
}>;

/** What the pages show. */
export type Overview = SyncState &
  Readonly<{
    /** Missing before the first read, and while the data is hidden. */
    lists?: DeadlineLists;
    /** Another account is signed in, so nothing saved is shown, on purpose. */
    hidden: boolean;
    /** Where that account is signed in. */
    hiddenBy?: Site;
    ed: EdOverview;
    /** The zone of the Moodle account, when it is known. */
    timeZone?: string;
    /** What the last sync could not read, by unit (G-09). */
    unread: readonly UnreadUnit[];
    /** Every unit in its group (S-11). Missing whenever `lists` is. */
    units?: Readonly<Record<Group, readonly SortedUnit[]>>;
  }>;

export async function readOverview(database: Database): Promise<Overview> {
  const { otherAccount, lastTry, lastRead, timeZone, running } =
    await siteState(database);
  const onEd = await edState(database);
  const hiddenBy = otherAccount
    ? 'moodle'
    : onEd.otherAccount
      ? 'ed'
      : undefined;
  const ed = defined({
    lastTry: onEd.lastTry,
    lastRead: hiddenBy ? undefined : onEd.lastRead,
  });
  const state = { ...defined({ lastTry, running }), ed };
  if (hiddenBy) return { ...state, hidden: true, hiddenBy, unread: [] };
  const saved = await allSaved(database, { lastRead, timeZone });
  if (!lastRead || !saved) return { ...state, hidden: false, unread: [] };
  return {
    ...state,
    hidden: false,
    lists: deadlineLists(saved),
    lastRead,
    ...(timeZone ? { timeZone } : {}),
    unread: unreadUnits(saved),
    units: sortedUnits(
      await database.units.toArray(),
      await readMoves(database),
      await database.courses.toArray(),
    ),
  };
}

/** Calls `show` now and after every change. Gives back how to stop. */
export function watchOverview(
  database: Database,
  show: (overview: Overview) => void,
  fail: (error: unknown) => void,
): () => void {
  const watching = liveQuery(() =>
    database.transaction(
      'r',
      [
        database.units,
        database.items,
        database.dates,
        database.sites,
        database.moves,
        database.courses,
      ],
      () => readOverview(database),
    ),
  ).subscribe(show, fail);
  return () => watching.unsubscribe();
}
