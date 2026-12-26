import { Dexie, type EntityTable } from 'dexie';
import type { Item, LastRead, SavedDate, Unit } from '../core/deadlines';
import type { SyncOutcome } from '../core/reading';
import type { PointInTime } from '../core/time';

/** What is known about one site: whose data this is, and how reading went. */
export type SiteState = {
  site: 'moodle';
  /** Everything in this database belongs to this account (P-17). */
  accountId?: number;
  /** A different account was seen last: nothing saved may be shown. */
  otherAccount: boolean;
  lastTry?: { at: PointInTime; outcome: SyncOutcome };
  lastRead?: LastRead;
};

export type Database = Dexie & {
  units: EntityTable<Unit, 'id'>;
  items: EntityTable<Item, 'id'>;
  dates: EntityTable<SavedDate, 'id'>;
  sites: EntityTable<SiteState, 'site'>;
};

/**
 * Opens Unidock's database on this computer and creates it when it is missing.
 *
 * A change to the tables is a new version here, with a step that brings older
 * data along (D-05). Never change a version that is already in use.
 */
export async function openDatabase(): Promise<Database> {
  const database = new Dexie('unidock') as Database;
  database.version(1).stores({});
  database.version(2).stores({
    units: 'id',
    items: 'id',
    dates: 'id',
    sites: 'site',
  });
  await database.open();
  return database;
}
