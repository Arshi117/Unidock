import { type Feed, isFeedWaiting, type SavedCourse } from './announcements';
import {
  type FoundDate,
  type Item,
  type LastRead,
  type SavedDate,
  type SavedItem,
  type SavedUnit,
  suddenlyEmpty,
  type Unit,
} from './deadlines';
import type { GradesFound } from './grades';
import type { Ask, Section } from './material';
import type { Reason } from './reading';
import { type Month, type PointInTime, pointInTime } from './time';
import { edUnit, type Moves } from './units';

/** What one month of the calendar holds. */
export type MonthFound = Readonly<{
  units: Unit[];
  items: Item[];
  dates: FoundDate[];
}>;

/** The assignments and quizzes of one unit, and what Moodle counts as done. */
export type UnitWork = Readonly<{
  /** False when a part of it could not be read. */
  complete: boolean;
  items: Item[];
  dates: FoundDate[];
  /** The IDs of all items, of any kind, that Moodle counts as done. */
  done: ReadonlySet<string>;
  /**
   * The IDs of all items, of any kind, with a mark above 0. Missing when the
   * grade page could not be read.
   */
  marked?: ReadonlySet<string>;
  /** The lines of the grade page. Missing when they could not be read. */
  grades?: GradesFound;
  /**
   * Whether Moodle keeps a completion, by the ID of the item, of any kind.
   * Missing when the unit's contents could not be read.
   */
  tracked?: ReadonlyMap<string, boolean>;
  /** All that stands in the unit. Missing when that could not be read. */
  material?: readonly Section[];
}>;

type Tried = Readonly<{
  id: string;
  tries: number;
  /** Why the last try failed. What an earlier one found is kept. */
  reason?: Reason;
}>;
export type MonthJob = Tried & Readonly<{ month: Month; found?: MonthFound }>;
export type UnitJob = Tried & Readonly<{ unit: Unit; found?: UnitWork }>;

/** What gives the deadlines. All of it is saved in one step at the end. */
export type DeadlineJob = MonthJob | UnitJob;
/**
 * The announcements of one unit on Moodle. They come after the deadlines and
 * are saved as they arrive, so the job only says whether that is done.
 */
export type NewsJob = Tried & Readonly<{ newsOf: number; found?: true }>;

/**
 * One small piece of a sync, saved with its result, so that a sync goes on
 * where it was when the browser stopped the background program (D-08).
 */
export type Job = DeadlineJob | NewsJob;

/**
 * One page of material, the last part of a sync (D-08). What to ask for is
 * computed from what is saved, so a job only says how often it was tried.
 */
export type MaterialJob = Tried &
  Readonly<{
    /** When its sync began. One of an older sync counts for nothing. */
    at: PointInTime;
    ask: Ask;
    found?: true;
  }>;
export const planMaterial = (
  asks: readonly Ask[],
  at: PointInTime,
): MaterialJob[] =>
  asks.map((ask) => ({
    id: [ask.unitId, ask.week, ...(ask.item ? [ask.item.id] : [])].join('/'),
    tries: 0,
    at,
    ask,
  }));

const isMonth = (job: Job): job is MonthJob => 'month' in job;
const isUnit = (job: Job): job is UnitJob => 'unit' in job;
export const isNews = (job: Job): job is NewsJob => 'newsOf' in job;
/** The unit a job asks about. */
export const unitOfJob = (job: Job | MaterialJob) =>
  'ask' in job
    ? job.ask.unitId
    : isNews(job)
      ? job.newsOf
      : isUnit(job)
        ? job.unit.id
        : undefined;

export const planNews = (unitIds: readonly number[]): NewsJob[] =>
  unitIds.map((newsOf) => ({ id: `news:${newsOf}`, tries: 0, newsOf }));

/** Each once, then a second try for what failed (P-21). */
export function openNews<J extends NewsJob | MaterialJob>(
  jobs: readonly J[],
): J[] {
  const untried = jobs.filter((job) => job.tries === 0);
  return untried.length > 0
    ? untried
    : jobs.filter((job) => job.tries === 1 && !job.found);
}

/** Their IDs sort in the order they are done: deadlines first (D-08). */
export function planJobs(
  months: readonly Month[],
  units: readonly Unit[],
): DeadlineJob[] {
  return [
    ...months.map((month) => ({
      id: `month:${month.year}-${String(month.month).padStart(2, '0')}`,
      tries: 0,
      month,
    })),
    ...units.map((unit) => ({ id: `unit:${unit.id}`, tries: 0, unit })),
  ];
}

/**
 * The Ed courses whose announcements a sync reads, without completed ones and
 * those Ed no longer lists. Each is saved as soon as it is read, so the one that waited longest comes first:
 * a sync that was interrupted goes on where it was (D-08).
 */
export function coursesToRead(
  courses: readonly SavedCourse[],
  feeds: readonly Feed[],
  moves: Moves,
): SavedCourse[] {
  const feedOf = new Map(feeds.map((feed) => [feed.id, feed]));
  const readAt = (course: SavedCourse) => {
    const feed = feedOf.get(edUnit(course.id));
    return isFeedWaiting(course, feed, moves) ? 0 : (feed?.readAt ?? 0);
  };
  return courses
    .filter(
      ({ id, unlisted }) =>
        !unlisted && moves.get(edUnit(id))?.to !== 'completed',
    )
    .sort((a, b) => readAt(a) - readAt(b) || a.id - b.id);
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * The time span these months surely cover. Moodle cuts months in the zone of
 * the account, so a day at each end is left out.
 */
export function covered(months: readonly Month[]) {
  const first = months[0];
  const last = months[months.length - 1];
  if (!first || !last) throw new Error('no months to read');
  return {
    from: pointInTime(Date.UTC(first.year, first.month - 1) + DAY),
    until: pointInTime(Date.UTC(last.year, last.month) - DAY),
  };
}

/** A list that stays empty for this long is believed (P-21). */
export const BELIEVE_EMPTY = DAY;

export const inCalendar = (date: FoundDate) =>
  date.source === 'calendar' && date.kind !== 'suggested';

/** What the last complete sync found, for noticing what is suddenly missing. */
export type Before = Readonly<{
  /** How many units were asked for. */
  asked: number;
  /** Units that had assignments or quizzes when they were last asked for. */
  units: ReadonlySet<number>;
  /** How many deadlines the calendar had in the months that are read now. */
  inCalendar: number;
}>;

export const unitsWithWork = (items: readonly Item[]) =>
  new Set(items.filter((item) => item.list).map((item) => item.unitId));

/** `saved` is without completed units: they are not asked for (P-18). */
export function whatWasThere(
  {
    units,
    items,
    dates,
  }: Readonly<{
    units: readonly SavedUnit[];
    items: readonly SavedItem[];
    dates: readonly SavedDate[];
  }>,
  last: LastRead | undefined,
  now: Readonly<{ from: PointInTime; until: PointInTime }>,
): Before {
  if (!last) return { asked: 0, units: new Set(), inCalendar: 0 };
  // A unit that comes back after a while was not in the last sync.
  const askedAt = new Map(units.map(({ id, lists }) => [id, lists?.at]));
  return {
    asked: units.filter(({ lists }) => lists && lists.at >= last.at).length,
    units: unitsWithWork(
      items.filter(
        (item) => item.seenAt >= (askedAt.get(item.unitId) ?? last.at),
      ),
    ),
    inCalendar: dates.filter(
      (date) =>
        inCalendar(date) &&
        date.at >= now.from &&
        date.at < now.until &&
        date.seenAt >= last.at,
    ).length,
  };
}

/**
 * The jobs to do now: first each once, then the check of P-21, which gives a
 * second try to whatever failed, is incomplete or is suddenly empty. There is
 * no third; the next sync tries again.
 */
export function openJobs(
  jobs: readonly DeadlineJob[],
  before: Before,
): DeadlineJob[] {
  const untried = jobs.filter((job) => job.tries === 0);
  if (untried.length > 0) return untried;
  const calendarGone = suddenlyEmpty(
    before.inCalendar,
    jobs
      .filter(isMonth)
      .flatMap((job) => job.found?.dates.filter(inCalendar) ?? []).length,
  );
  return jobs.filter((job) => {
    if (job.tries !== 1) return false;
    if (!job.found) return true;
    if (isMonth(job)) return calendarGone;
    const { complete, items } = job.found;
    return !complete || (before.units.has(job.unit.id) && items.length === 0);
  });
}

export type Gathered = Readonly<{
  units: SavedUnit[];
  items: Item[];
  dates: FoundDate[];
  /** Of each unit whose sections were read. */
  material: readonly UnitSections[];
  grades: readonly UnitGrades[];
  read: LastRead;
}>;
/** Without `found` the grade page of the unit could not be read. */
export type UnitGrades = Readonly<{ unitId: number; found?: GradesFound }>;
export type UnitSections = Readonly<{
  unitId: number;
  sections: readonly Section[];
}>;

/**
 * What all jobs found together, or why it is not enough. A month that cannot be
 * read ends the sync, because its silence would look like "nothing due". One
 * unit without an answer may be a fault of that unit's page, and is marked as
 * not read; a second one means that Moodle itself does not answer.
 */
export function gather(
  jobs: readonly Job[],
  at: PointInTime,
): Gathered | Reason {
  const months = jobs.filter(isMonth);
  for (const job of months) if (!job.found) return job.reason ?? 'unreachable';
  const silent = jobs.filter(
    (job) => isUnit(job) && !job.found && job.reason === 'unreachable',
  );
  if (silent.length > 1) return 'unreachable';
  return {
    ...together(jobs, at),
    read: { at, ...covered(months.map((job) => job.month)) },
  };
}

/** The records of these jobs, each once. */
export function together(
  jobs: readonly Job[],
  at: PointInTime,
): Omit<Gathered, 'read'> {
  const months = jobs.filter(isMonth);
  const units = jobs.filter(isUnit);

  // The unit list wins over what the calendar says about a course, and a
  // unit's lists over what it says about an item. The dates of both stay,
  // because comparing them is the point (D-11).
  const unitById = new Map<number, SavedUnit>();
  const itemById = new Map<string, Item>();
  const dateById = new Map<string, FoundDate>();
  const done = new Set(units.flatMap((job) => [...(job.found?.done ?? [])]));
  const marked = new Set(
    units.flatMap((job) => [...(job.found?.marked ?? [])]),
  );
  const tracked = new Map(
    units.flatMap((job) => [...(job.found?.tracked ?? [])]),
  );
  for (const { found } of months) {
    for (const unit of found?.units ?? []) unitById.set(unit.id, unit);
    for (const item of found?.items ?? [])
      itemById.set(
        item.id,
        done.has(item.id) ? { ...item, progress: 'complete' } : item,
      );
    for (const date of found?.dates ?? []) dateById.set(date.id, date);
  }
  for (const { unit, found } of units) {
    const complete = found?.complete ?? false;
    unitById.set(unit.id, {
      ...unit,
      lists: {
        at,
        complete,
        ...(found?.marked ? {} : { marksUnread: true }),
      },
    });
    for (const item of found?.items ?? []) itemById.set(item.id, item);
    for (const date of found?.dates ?? []) dateById.set(date.id, date);
  }
  return {
    units: [...unitById.values()],
    items: [...itemById.values()].map((item) => {
      const isTracked = tracked.get(item.id);
      return {
        ...item,
        ...(marked.has(item.id) ? { marked: true } : {}),
        ...(isTracked === undefined ? {} : { tracked: isTracked }),
      };
    }),
    dates: [...dateById.values()],
    material: units.flatMap(({ unit, found }) =>
      found?.material ? { unitId: unit.id, sections: found.material } : [],
    ),
    grades: units.map(({ unit, found }) => ({
      unitId: unit.id,
      ...(found?.grades && { found: found.grades }),
    })),
  };
}
