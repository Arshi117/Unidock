import { liveQuery } from 'dexie';
import { isNewsWaiting, unitsWithNews } from '../core/announcements';
import {
  changedDeadlines,
  type DeadlineLists,
  deadlineLists,
  type Item,
  type LastRead,
  type Row,
  type Saved,
  type SavedDate,
  type SavedItem,
  type SavedUnit,
  suddenlyEmpty,
  type Tick,
  type UnreadUnit,
  unreadUnits,
  withLessons,
} from '../core/deadlines';
import {
  BELIEVE_EMPTY,
  type Before,
  type DeadlineJob,
  type Gathered,
  inCalendar,
  isNews,
  type Job,
  type NewsJob,
  planNews,
  type UnitSections,
  unitsWithWork,
  whatWasThere,
} from '../core/jobs';
import {
  datedLessons,
  type LessonList,
  lessonRows,
  toKeep,
  unreadLists,
} from '../core/material';
import type { SyncOutcome } from '../core/reading';
import { isRunning, type SyncState } from '../core/schedule';
import { type PointInTime, pointInTime } from '../core/time';
import {
  byUnit,
  edUnit,
  type Group,
  isCompleted,
  isWaiting,
  joinMoves,
  type Moves,
  moodleUnit,
  type OtherPage,
  otherPages,
  type Site,
  type SortedUnit,
  sortedUnits,
  thisSemester,
  toSave,
  type UnitKey,
  withoutCompleted,
} from '../core/units';
import { type EchoOverview, echoOf } from '../core/videos';
import {
  type Database,
  defined,
  edState,
  isSomebodyElse,
  type SiteState,
  siteState,
} from './database';
import { saveGrades } from './grades';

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
  const { sites, jobs, moves, courses, ticks, material, grades } = database;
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
      ticks,
      material,
      grades,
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
        // One may have been moved since its lists were asked for.
        const isOpen = ({ unitId }: { unitId: number }) =>
          !isCompleted(sorted, unitId);
        await saveSections(database, found.material.filter(isOpen), read.at);
        await saveGrades(database, found.grades.filter(isOpen), read.at);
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

/** Nothing is ever removed: what is gone stays, marked (see material.ts). */
async function saveSections(
  { material }: Database,
  found: readonly UnitSections[],
  at: PointInTime,
) {
  for (const { unitId, sections } of found) {
    const id = moodleUnit(unitId);
    await material.put(toKeep(id, sections, await material.get(id), at));
  }
}

/** One unit with its items, and which of them had work when it was last read. */
async function unitRecords(database: Database, unitId: number) {
  const unit = await database.units.get(unitId);
  const items = await database.items
    .filter((item) => item.unitId === unitId)
    .toArray();
  const never = pointInTime(0);
  const { units: before } = whatWasThere(
    { units: unit ? [unit] : [], items, dates: [] },
    unit?.lists && { at: unit.lists.at, from: never, until: never },
    { from: never, until: never },
  );
  return { unit, items, before };
}

/** A unit to read alone, with what it had before, for the check after it. */
export async function readAlone(database: Database, unitId: number) {
  const { unit, before } = await unitRecords(database, unitId);
  return { unit, before: { asked: 0, units: before, inCalendar: 0 } };
}

/**
 * Saves one unit that was read alone, because the student pressed "Sync now" in
 * it (P-18). Only its own records change. The calendar was not asked, so what
 * it said of the unit still stands.
 */
export function saveAlone(
  database: Database,
  {
    accountId,
    unitId,
    at,
    ...found
  }: Omit<Gathered, 'read'> &
    Readonly<{ accountId: number; unitId: number; at: PointInTime }>,
): Promise<'done' | 'changed' | 'otherAccount'> {
  const { units, items, dates, sites, material, grades } = database;
  return database.transaction(
    'rw',
    [units, items, dates, sites, material, grades],
    async () => {
      const state = await siteState(database);
      if (isSomebodyElse(state, accountId, await edState(database)))
        return 'otherAccount';
      const saved = await unitRecords(database, unitId);
      const readAt = saved.unit?.lists?.at ?? 0;
      const checked = doubtEmptyUnits(found.units, found.items, saved.before);
      await units.bulkPut(checked);
      await items.bulkPut(
        keepWhatIsKnown(checked, found.items, saved.items).map((item) => ({
          ...item,
          seenAt: at,
        })),
      );
      const own = new Set(saved.items.map(({ id }) => id));
      await dates
        .filter(
          ({ itemId, source, seenAt }) =>
            source === 'calendar' && own.has(itemId) && seenAt >= readAt,
        )
        .modify({ seenAt: at });
      await dates.bulkPut(found.dates.map((date) => ({ ...date, seenAt: at })));
      await saveSections(database, found.material, at);
      await saveGrades(database, found.grades, at);
      return checked.every((unit) => unit.lists?.complete) ? 'done' : 'changed';
    },
  );
}

/** Notes that Moodle asks for a sign-in. A sync that is under way goes on. */
export function noteSignedOut(
  database: Database,
  at: PointInTime,
): Promise<void> {
  return database.transaction('rw', database.sites, async () => {
    const state = await siteState(database);
    await database.sites.put({
      ...state,
      lastTry: { at, outcome: 'signedOut' },
    });
  });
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
 * Where a unit was not read in full, what was handed in before stays so, and
 * where its grade page was not read, what had a mark. The same holds for whether
 * Moodle keeps a completion.
 */
function keepWhatIsKnown(
  units: readonly SavedUnit[],
  items: readonly Item[],
  saved: readonly SavedItem[],
): Omit<SavedItem, 'seenAt'>[] {
  const partly = new Set(
    units.filter((unit) => unit.lists?.complete === false).map(({ id }) => id),
  );
  const marksUnread = new Set(
    units.filter((unit) => unit.lists?.marksUnread).map(({ id }) => id),
  );
  const before = new Map(saved.map((item) => [item.id, item]));
  return items.map((item) => {
    const { changed, progress, marked, tracked } = before.get(item.id) ?? {};
    return {
      ...item,
      ...(changed ? { changed } : {}),
      ...(!item.progress && progress && partly.has(item.unitId)
        ? { progress }
        : {}),
      ...(marked && marksUnread.has(item.unitId) ? { marked } : {}),
      ...(item.tracked === undefined && tracked !== undefined
        ? { tracked }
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

export const readJobs = async (database: Database): Promise<DeadlineJob[]> =>
  (await database.jobs.toArray()).flatMap((job) => (isNews(job) ? [] : job));
export const readNewsJobs = async (database: Database): Promise<NewsJob[]> =>
  (await database.jobs.toArray()).filter(isNews);
export const saveJobs = (database: Database, jobs: readonly Job[]) =>
  database.jobs.bulkPut([...jobs]);

/** Whether a unit was moved back and its deadlines were not read since. */
export async function isUnitWaiting(database: Database): Promise<boolean> {
  const [{ lastRead }, units, moves] = await Promise.all([
    siteState(database),
    database.units.toArray(),
    readMoves(database),
  ]);
  return (
    lastRead !== undefined &&
    units.some((unit) => isWaiting(unit, moves, lastRead))
  );
}

/** The units whose announcements are read, with how that stands. */
async function newsState(database: Database) {
  const [{ lastRead }, units, moves, feeds] = await Promise.all([
    siteState(database),
    database.units.toArray(),
    readMoves(database),
    database.feeds.toArray(),
  ]);
  const feedOf = new Map(feeds.map((feed) => [feed.id, feed]));
  return unitsWithNews(units, moves, lastRead).map((unit) => {
    const feed = feedOf.get(moodleUnit(unit.id));
    return { unit, feed, isWaiting: isNewsWaiting(unit, feed, moves) };
  });
}

export async function readSyncState(database: Database): Promise<SyncState> {
  const state = await siteState(database);
  if (!state.lastRead) return state;
  const waiting =
    (await isUnitWaiting(database)) ||
    (await newsState(database)).some((unit) => unit.isWaiting);
  return { ...state, waiting };
}

/**
 * Begins the second part of a sync, the announcements. The one that waited
 * longest comes first. Until `endNews` the sync counts as under way, so it goes
 * on when the browser stops it (D-08).
 */
export function beginNews(database: Database, at: PointInTime): Promise<void> {
  const { sites, jobs, units, moves, courses, feeds } = database;
  return database.transaction(
    'rw',
    [sites, jobs, units, moves, courses, feeds],
    async () => {
      const waited = (await newsState(database)).sort(
        (a, b) =>
          Number(b.isWaiting) - Number(a.isWaiting) ||
          (a.feed?.readAt ?? 0) - (b.feed?.readAt ?? 0) ||
          a.unit.id - b.unit.id,
      );
      await jobs.clear();
      await jobs.bulkPut(planNews(waited.map(({ unit }) => unit.id)));
      const begun: SiteState = {
        ...(await siteState(database)),
        running: at,
      };
      await sites.put(begun);
    },
  );
}

/** When the announcements that are being read began, if a sync was there. */
export async function newsUnderWay(
  database: Database,
  now: PointInTime,
): Promise<PointInTime | undefined> {
  const state = await siteState(database);
  return isRunning(state, now) && (await readNewsJobs(database)).length > 0
    ? state.running
    : undefined;
}

/**
 * Ends a sync after the announcements. Units that were not read are marked, for
 * the line on top of the page. A sign-out concerns all of Moodle.
 */
export function endNews(
  database: Database,
  at: PointInTime,
  outcome: 'done' | 'signedOut' | 'otherAccount',
): Promise<void> {
  const { sites, jobs, feeds } = database;
  return database.transaction('rw', [sites, jobs, feeds], async () => {
    for (const { newsOf, found } of await readNewsJobs(database)) {
      if (found || outcome !== 'done') continue;
      const id = moodleUnit(newsOf);
      const feed = (await feeds.get(id)) ?? { id, firstAt: at };
      await feeds.put({ ...feed, failedAt: at });
    }
    await jobs.clear();
    await sites.put(
      defined({
        ...(await siteState(database)),
        ...NOT_RUNNING,
        ...(outcome === 'done' ? {} : { lastTry: { at, outcome } }),
      }),
    );
  });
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
  const [records, moves, ticks] = await Promise.all([
    allRecords(database),
    readMoves(database),
    database.ticks.toArray(),
  ]);
  return thisSemester(
    { ...records, ticks, last: lastRead, timeZone: timeZone ?? 'UTC' },
    moves,
  );
}

/**
 * What the lessons on Ed add to the deadlines of these units (P-32). Slides
 * hold long texts, so only those of a lesson with a date that has been begun
 * are read: of all others their number is known without.
 */
async function readLessonRows(
  database: Database,
  units: readonly SortedUnit[],
  lists: ReadonlyMap<UnitKey, LessonList>,
  ticks: readonly Tick[],
): Promise<Row[]> {
  const shelves = units.flatMap((unit) => {
    const list = unit.onEd && lists.get(edUnit(unit.onEd));
    return list ? [{ unit, courseId: unit.onEd ?? 0, list }] : [];
  });
  const begun = shelves
    .flatMap(({ list }) => datedLessons(list))
    .filter(({ status }) => status === 'begun');
  const saved =
    begun.length === 0
      ? []
      : await database.slides.bulkGet(begun.map(({ id }) => id));
  const slides = new Map(saved.flatMap((one) => (one ? [[one.id, one]] : [])));
  return shelves.flatMap(({ unit, courseId, list }) =>
    lessonRows(unit, { courseId, list, slides }, ticks),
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
    /**
     * Missing before the first read, and while the data is hidden. Before that
     * of Moodle, which `lastRead` is of, they can hold lessons of Ed alone.
     */
    lists?: DeadlineLists;
    /** Another account is signed in, so nothing saved is shown, on purpose. */
    hidden: boolean;
    /** Where that account is signed in. */
    hiddenBy?: Site;
    ed: EdOverview;
    /** Missing until a unit with lecture recordings was asked for them. */
    echo?: EchoOverview;
    /** The zone of the Moodle account, when it is known. */
    timeZone?: string;
    /** What the last sync could not read, by unit (G-09). */
    unread: readonly UnreadUnit[];
    /** Every unit in its group (S-11). Missing whenever `lastRead` is. */
    units?: Readonly<Record<Group, readonly SortedUnit[]>>;
    /** The pages on Moodle that are no units (P-24). Missing as `units` is. */
    otherPages?: readonly OtherPage[];
    /** The last try to read announcements on Moodle failed for some unit. */
    newsFailed?: Readonly<{ since?: PointInTime }>;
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
  const known = { ...defined({ lastTry, running }), ed };
  if (hiddenBy) return { ...known, hidden: true, hiddenBy, unread: [] };
  const state = {
    ...known,
    ...defined({ echo: echoOf(await database.tools.toArray()) }),
  };
  // All at once. After a long row of reads one by one, Dexie loses the
  // transaction of the page that asks, and nothing can be shown.
  const [saved, onMoodle, moves, courses, ticks, shelves, news] =
    await Promise.all([
      allSaved(database, { lastRead, timeZone }),
      database.units.toArray(),
      readMoves(database),
      database.courses.toArray(),
      database.ticks.toArray(),
      database.lessons.toArray(),
      newsState(database),
    ]);
  const units = sortedUnits(onMoodle, moves, courses);
  const lessonLists = new Map(shelves.map((list) => [list.id, list]));
  const lessons = await readLessonRows(
    database,
    units.semester,
    lessonLists,
    ticks,
  );
  // A course that Ed no longer lists is not asked for.
  const unlisted = new Set(
    courses.filter((course) => course.unlisted).map(({ id }) => id),
  );
  const notRead =
    onEd.lastRead === undefined
      ? []
      : unreadLists(
          units.semester.filter(({ onEd = 0 }) => !unlisted.has(onEd)),
          lessonLists,
          onEd.lastRead,
        );
  if (!lastRead || !saved)
    return {
      ...state,
      hidden: false,
      ...(lessons.length > 0
        ? {
            lists: withLessons(
              undefined,
              lessons.map((row) => ({
                ...row,
                ...(row.lesson
                  ? { lesson: { ...row.lesson, onlyOnEd: true } }
                  : {}),
              })),
            ),
          }
        : {}),
      unread: notRead,
    };
  const failed = news.filter(({ feed }) => feed?.failedAt !== undefined);
  const since = failed.flatMap(({ feed }) => feed?.readAt ?? []);
  return {
    ...state,
    hidden: false,
    lists: withLessons(deadlineLists(saved), lessons),
    lastRead,
    ...(timeZone ? { timeZone } : {}),
    unread: [...unreadUnits(saved), ...notRead],
    ...(failed.length === 0
      ? {}
      : {
          newsFailed: since.length
            ? { since: pointInTime(Math.min(...since)) }
            : {},
        }),
    units,
    otherPages: otherPages(onMoodle),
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
        database.feeds,
        database.ticks,
        database.lessons,
        database.slides,
        database.tools,
      ],
      () => readOverview(database),
    ),
  ).subscribe(show, fail);
  return () => watching.unsubscribe();
}
