import { Dexie, type EntityTable } from 'dexie';
import type {
  Feed,
  SavedAnnouncement,
  SavedCourse,
} from '../core/announcements';
import type {
  LastRead,
  SavedDate,
  SavedItem,
  SavedUnit,
  Tick,
} from '../core/deadlines';
import type { SavedGraded, SavedGrades, SavedWorth } from '../core/grades';
import type { Job, MaterialJob } from '../core/jobs';
import type {
  LessonList,
  Material,
  SavedQuiz,
  SavedSlides,
  SavedTask,
  SavedText,
  SavedWeek,
} from '../core/material';
import type { SyncOutcome } from '../core/reading';
import type { Renewal } from '../core/schedule';
import type { SavedIndex } from '../core/search';
import type { SavedSetting } from '../core/settings';
import type { PointInTime } from '../core/time';
import type { Move } from '../core/units';
import type { SavedTool } from '../core/videos';

/** What is known about Moodle: whose data this is, and how reading went. */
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

/** The same about Ed, whose list of courses covers no span of time. */
export type EdState = {
  site: 'ed';
  accountId?: number;
  otherAccount: boolean;
  lastTry?: { at: PointInTime; outcome: SyncOutcome };
  lastRead?: PointInTime;
  emptySince?: PointInTime;
  /** Saved, because the browser stops the background program (D-08). */
  renewal?: Renewal;
};

export const siteState = async (database: Database): Promise<SiteState> => {
  const state = await database.sites.get('moodle');
  return state?.site === 'moodle'
    ? state
    : { site: 'moodle', otherAccount: false };
};
export const edState = async (database: Database): Promise<EdState> => {
  const state = await database.sites.get('ed');
  return state?.site === 'ed' ? state : { site: 'ed', otherAccount: false };
};

/**
 * Whether the account seen on one site is not the one the data belongs to
 * (P-17). A site whose account is not known yet takes the one it sees (D-05),
 * but not while the other site shows somebody else: it would be theirs.
 */
export const isSomebodyElse = (
  { accountId }: SiteState | EdState,
  seen: number,
  otherSite: SiteState | EdState,
) => (accountId === undefined ? otherSite.otherAccount : accountId !== seen);

/** Leaves out what is undefined, which the types keep apart from missing. */
export function defined<T extends object>(
  record: T,
): { [K in keyof T]: Exclude<T[K], undefined> } {
  return Object.fromEntries(
    Object.entries(record).filter(([, value]) => value !== undefined),
  ) as { [K in keyof T]: Exclude<T[K], undefined> };
}

export type Database = Dexie & {
  units: EntityTable<SavedUnit, 'id'>;
  items: EntityTable<SavedItem, 'id'>;
  dates: EntityTable<SavedDate, 'id'>;
  sites: EntityTable<SiteState | EdState, 'site'>;
  /** The jobs of the sync that is under way, with what they found. */
  jobs: EntityTable<Job, 'id'>;
  /** What the student sorted. Written only by a press (`moveAnyUnit`). */
  moves: EntityTable<Move, 'id'>;
  /** What the student marked done. Written only by a press (`markDone`). */
  ticks: EntityTable<Tick, 'id'>;
  /** What the student set. Written only by a press (`changeSetting`). */
  settings: EntityTable<SavedSetting, 'id'>;
  /** The student's courses on Ed. */
  courses: EntityTable<SavedCourse, 'id'>;
  announcements: EntityTable<SavedAnnouncement, 'id'>;
  /** How the reading of each course's announcements stands. */
  feeds: EntityTable<Feed, 'id'>;
  /** The sections of each unit with their items. */
  material: EntityTable<Material, 'id'>;
  /** What stands on the page of each week, with the texts between the items. */
  weeks: EntityTable<SavedWeek, 'id'>;
  /** The content of text pages and folders. */
  texts: EntityTable<SavedText, 'id'>;
  /** The list of lessons of each course on Ed. */
  lessons: EntityTable<LessonList, 'id'>;
  /** The slides of each lesson, with their texts. */
  slides: EntityTable<SavedSlides, 'id'>;
  /** The questions of each quiz in them, with the student's own answers. */
  quizzes: EntityTable<SavedQuiz, 'id'>;
  /** What the student handed in last for each code task in them. */
  tasks: EntityTable<SavedTask, 'id'>;
  /** The same as `jobs`, for the last part of a sync. */
  materialJobs: EntityTable<MaterialJob, 'id'>;
  /** What the grade page of each unit says, by the unit. */
  grades: EntityTable<SavedGrades, 'id'>;
  /** What its parts are worth, as the student saved it (P-23). */
  worths: EntityTable<SavedWorth, 'id'>;
  /** When each assignment was graded, by the assignment. */
  graded: EntityTable<SavedGraded, 'id'>;
  /** The tools of each unit, with the lectures of those that lead to some. */
  tools: EntityTable<SavedTool, 'id'>;
  /** What search finds things by. Made from the other tables (D-14). */
  search: EntityTable<SavedIndex, 'id'>;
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
  database.version(6).stores({ courses: 'id' });
  database.version(7).stores({ announcements: 'id, unit', feeds: 'id' });
  database.version(8).stores({ ticks: 'id' });
  database.version(9).stores({ settings: 'id' });
  database.version(10).stores({ material: 'id' });
  database
    .version(11)
    .stores({ weeks: 'id, unit', texts: 'id, unit', materialJobs: 'id' });
  database.version(12).stores({ lessons: 'id', slides: 'id, unit' });
  // These lists were read without the dates on them, which nobody has looked
  // at. So they count as not read by the last sync, until the next one (H-03).
  database.version(13).upgrade((change) =>
    change
      .table('lessons')
      .toCollection()
      .modify((list: LessonList & { missed?: unknown }) => {
        list.missed = { times: 1 };
      }),
  );
  database.version(14).stores({ quizzes: 'id, unit' });
  // Slides were kept without the numbers of their code tasks. Without its sign
  // a lesson is read again in the next sync, and stays as it is until then.
  database
    .version(15)
    .stores({ tasks: 'id, unit' })
    .upgrade((change) =>
      change
        .table('slides')
        .toCollection()
        .modify((saved: SavedSlides & { sign?: string }) => {
          if (saved.slides.some(({ kind }) => kind === 'code'))
            delete saved.sign;
        }),
    );
  database.version(16).stores({ grades: 'id' });
  database.version(17).stores({ worths: 'id' });
  database.version(18).stores({ graded: 'id' });
  database.version(19).stores({ tools: 'id, unit' });
  // Where a video is was not kept before, as above.
  database.version(20).upgrade((change) =>
    change
      .table('slides')
      .toCollection()
      .modify((saved: SavedSlides & { sign?: string }) => {
        if (
          saved.slides.some(
            ({ kind, html }) =>
              kind === 'video' || html?.includes('<object type="video"'),
          )
        )
          delete saved.sign;
      }),
  );
  database.version(21).stores({ search: 'id' });
  await database.open();
  return database;
}
