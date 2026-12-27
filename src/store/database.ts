import { Dexie, type EntityTable } from 'dexie';
import type {
  LastRead,
  SavedDate,
  SavedItem,
  SavedUnit,
} from '../core/deadlines';
import type { Job } from '../core/jobs';
import type { SyncOutcome } from '../core/reading';
import type { PointInTime } from '../core/time';
import type { Move } from '../core/units';

/** What is known about one site: whose data this is, and how reading went. */
export type SiteState = {
  site: 'moodle';
  /** Everything in this database belongs to this account (P-17). */
  accountId?: number;
  /** A different account was seen last: nothing saved may be shown. */
  otherAccount: boolean;
  /** The zone of the account, in which its pages write dates (P-16). */
  timeZone?: string;
  lastTry?: { at: PointInTime; outcome: SyncOutcome };
  lastRead?: LastRead;
  /** When the sync that is under way began. Its jobs are in `jobs`. */
  running?: PointInTime;
  /** Since when a list that had entries comes back empty (P-21). */
  emptySince?: PointInTime;
};

export type Database = Dexie & {
  units: EntityTable<SavedUnit, 'id'>;
  items: EntityTable<SavedItem, 'id'>;
  dates: EntityTable<SavedDate, 'id'>;
  sites: EntityTable<SiteState, 'site'>;
  /** The jobs of the sync that is under way, with what they found. */
  jobs: EntityTable<Job, 'id'>;
  /** What the student sorted. Written only by a press (`units.ts`). */
  moves: EntityTable<Move, 'id'>;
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
  // Items are now known by the number of their page on Moodle, because the
  // lists of a unit know no other. The dates keep their numbers, so the next
  // sync leads each to its new item, and none is lost before that.
  database.version(3).upgrade(async (change) => {
    await change.table('items').toCollection().modify({ seenAt: 0 });
    await change.table('dates').toCollection().modify({ kind: 'due' });
  });
  database.version(4).stores({ jobs: 'id' });
  // Nobody has sorted yet, so every unit starts in "This semester".
  database.version(5).stores({ moves: 'id' });
  await database.open();
  return database;
}
