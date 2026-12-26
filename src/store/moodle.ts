import { liveQuery } from 'dexie';
import {
  type DeadlineLists,
  deadlineLists,
  type FoundDate,
  type Item,
  type LastRead,
  type SavedItem,
  type SavedUnit,
  suddenlyEmpty,
} from '../core/deadlines';
import type { SyncOutcome } from '../core/reading';
import type { PointInTime } from '../core/time';
import type { Database, SiteState } from './database';

const UNKNOWN: SiteState = { site: 'moodle', otherAccount: false };

const siteState = async (database: Database): Promise<SiteState> =>
  (await database.sites.get('moodle')) ?? UNKNOWN;

/**
 * Compares the account that is signed in with the one the data belongs to, and
 * hides or shows what is saved accordingly (P-17, invariant 7). True when the
 * data may be used for this account; an empty database suits anyone.
 */
export function checkAccount(
  database: Database,
  accountId: number,
): Promise<boolean> {
  return database.transaction('rw', database.sites, async () => {
    const state = await siteState(database);
    const same = state.accountId === undefined || state.accountId === accountId;
    await database.sites.put({ ...state, otherAccount: !same });
    return same;
  });
}

export type CompleteRead = Readonly<{
  accountId: number;
  timeZone?: string;
  units: readonly SavedUnit[];
  items: readonly Item[];
  dates: readonly FoundDate[];
  read: LastRead;
}>;

/**
 * Saves one complete read, all of it or nothing. Nothing is ever removed: a
 * date that is no longer listed keeps its old `seenAt`, which marks it.
 */
export function saveRead(
  database: Database,
  { accountId, timeZone, units, items, dates, read }: CompleteRead,
): Promise<SyncOutcome> {
  const { sites } = database;
  return database.transaction(
    'rw',
    [database.units, database.items, database.dates, sites],
    async (): Promise<SyncOutcome> => {
      const state = await siteState(database);
      if (state.accountId !== undefined && state.accountId !== accountId) {
        await sites.put({
          ...state,
          otherAccount: true,
          lastTry: { at: read.at, outcome: 'otherAccount' },
        });
        return 'otherAccount';
      }
      const inCalendar = (date: FoundDate) =>
        date.source === 'calendar' && date.kind !== 'suggested';
      const before = await database.dates
        .filter(
          (date) =>
            inCalendar(date) &&
            date.at >= read.from &&
            date.at < read.until &&
            date.seenAt >= (state.lastRead?.at ?? 0),
        )
        .count();
      const cutOff =
        suddenlyEmpty(before, dates.filter(inCalendar).length) ||
        suddenlyEmpty(await database.units.count(), units.length);
      const outcome = cutOff ? 'changed' : 'done';
      if (!cutOff) {
        const saved = await database.items.toArray();
        const checked = doubtEmptyUnits(units, items, saved, state.lastRead);
        await database.units.bulkPut(checked);
        await database.items.bulkPut(
          keepProgress(checked, items, saved).map((item) => ({
            ...item,
            seenAt: read.at,
          })),
        );
        await database.dates.bulkPut(
          dates.map((date) => ({ ...date, seenAt: read.at })),
        );
      }
      await sites.put({
        ...state,
        accountId,
        otherAccount: false,
        lastTry: { at: read.at, outcome },
        ...(cutOff
          ? {}
          : { lastRead: read, ...(timeZone ? { timeZone } : {}) }),
      });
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
  saved: readonly SavedItem[],
  last: LastRead | undefined,
): SavedUnit[] {
  const listing = (all: readonly Item[]) =>
    new Set(all.filter((item) => item.list).map((item) => item.unitId));
  const now = listing(items);
  const before = listing(
    saved.filter((item) => last !== undefined && item.seenAt >= last.at),
  );
  return units.map((unit) =>
    unit.lists && before.has(unit.id) && !now.has(unit.id)
      ? { ...unit, lists: { ...unit.lists, complete: false } }
      : unit,
  );
}

/** Where a unit was not read in full, what was handed in before stays so. */
function keepProgress(
  units: readonly SavedUnit[],
  items: readonly Item[],
  saved: readonly SavedItem[],
): Item[] {
  const partly = new Set(
    units.filter((unit) => unit.lists?.complete === false).map(({ id }) => id),
  );
  const before = new Map(saved.map((item) => [item.id, item.progress]));
  return items.map((item) => {
    const progress = item.progress ?? before.get(item.id);
    return partly.has(item.unitId) && progress ? { ...item, progress } : item;
  });
}

/** Notes a sync that ended without a complete read. Saved data stays. */
export function noteFailure(
  database: Database,
  outcome: Exclude<SyncOutcome, 'done'>,
  at: PointInTime,
): Promise<void> {
  return database.transaction('rw', database.sites, async () => {
    const state = await siteState(database);
    await database.sites.put({ ...state, lastTry: { at, outcome } });
  });
}

/** What the deadlines page shows. */
export type Overview = Readonly<{
  /** Missing before the first read, and while the data is hidden. */
  lists?: DeadlineLists;
  /** Another account is signed in, so nothing saved is shown, on purpose. */
  hidden: boolean;
  lastTry?: SyncOutcome;
  lastRead?: LastRead;
  /** The zone of the Moodle account, when it is known. */
  timeZone?: string;
  /** Units whose assignments or quizzes could not all be read. */
  partly: readonly string[];
}>;

export async function readOverview(database: Database): Promise<Overview> {
  const { otherAccount, lastTry, lastRead, timeZone } =
    await siteState(database);
  const tried = lastTry ? { lastTry: lastTry.outcome } : {};
  if (otherAccount || !lastRead)
    return { hidden: otherAccount, partly: [], ...tried };
  const [units, items, dates] = await Promise.all([
    database.units.toArray(),
    database.items.toArray(),
    database.dates.toArray(),
  ]);
  return {
    lists: deadlineLists({
      units,
      items,
      dates,
      last: lastRead,
      timeZone: timeZone ?? 'UTC',
    }),
    hidden: false,
    ...tried,
    lastRead,
    ...(timeZone ? { timeZone } : {}),
    partly: units
      .filter(({ lists }) => lists?.at === lastRead.at && !lists.complete)
      .map((unit) => unit.code ?? unit.name)
      .sort(),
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
      [database.units, database.items, database.dates, database.sites],
      () => readOverview(database),
    ),
  ).subscribe(show, fail);
  return () => watching.unsubscribe();
}
