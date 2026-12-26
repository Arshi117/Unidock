import { liveQuery } from 'dexie';
import {
  deadlineRows,
  type FoundDate,
  type Item,
  type LastRead,
  type Row,
  suddenlyEmpty,
  type Unit,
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
  units: readonly Unit[];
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
  { accountId, units, items, dates, read }: CompleteRead,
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
      const before = await database.dates
        .filter(
          (date) =>
            date.at >= read.from &&
            date.at < read.until &&
            date.seenAt >= (state.lastRead?.at ?? 0),
        )
        .count();
      const cutOff =
        suddenlyEmpty(before, dates.length) ||
        suddenlyEmpty(await database.units.count(), units.length);
      const outcome = cutOff ? 'changed' : 'done';
      if (!cutOff) {
        await database.units.bulkPut([...units]);
        await database.items.bulkPut([...items]);
        await database.dates.bulkPut(
          dates.map((date) => ({ ...date, seenAt: read.at })),
        );
      }
      await sites.put({
        ...state,
        accountId,
        otherAccount: false,
        lastTry: { at: read.at, outcome },
        ...(cutOff ? {} : { lastRead: read }),
      });
      return outcome;
    },
  );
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
  rows: readonly Row[];
  /** Another account is signed in, so `rows` is empty on purpose. */
  hidden: boolean;
  lastTry?: SyncOutcome;
  lastRead?: LastRead;
}>;

export async function readOverview(database: Database): Promise<Overview> {
  const { otherAccount, lastTry, lastRead } = await siteState(database);
  const tried = lastTry ? { lastTry: lastTry.outcome } : {};
  if (otherAccount) return { rows: [], hidden: true, ...tried };
  if (!lastRead) return { rows: [], hidden: false, ...tried };
  const [units, items, dates] = await Promise.all([
    database.units.toArray(),
    database.items.toArray(),
    database.dates.toArray(),
  ]);
  return {
    rows: deadlineRows(units, items, dates, lastRead),
    hidden: false,
    ...tried,
    lastRead,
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
