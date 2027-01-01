import type { SavedLesson } from './material';
import { type PointInTime, sameOnTheClock } from './time';
import type { UnitKey } from './units';

export type Unit = Readonly<{
  /** Moodle's number of the course. */
  id: number;
  name: string;
  /** Missing on Moodle pages that are no unit, such as a hub (P-03). */
  code?: string;
}>;

export type SavedUnit = Unit &
  Readonly<{
    /**
     * When its assignments and quizzes were last asked for, and whether all of
     * the answer could be read. Missing when only the calendar names the unit.
     */
    lists?: Readonly<{
      at: PointInTime;
      complete: boolean;
      /** Its grade page could not be read, so its marks are from before. */
      marksUnread?: true;
    }>;
  }>;

/**
 * What a unit's own pages say about the date of an assignment or quiz (P-20).
 * `closed`: Moodle names it, but it is not open to the student yet, and its
 * date is not shown.
 */
export type ListSays = 'dated' | 'noDate' | 'unreadable' | 'closed';

/** How far the student is. Missing: not done, as far as Moodle shows. */
export type Progress =
  /** Moodle counts it as done (P-15). */
  | 'complete'
  /** Moodle counts it as done, but says that nothing was submitted. */
  | 'completeUnsubmitted'
  | 'submitted'
  /** A quiz with a mark. The mark itself is not kept. */
  | 'attempted'
  /** It has a mark, and its deadline has passed. Never saved: see `asOf`. */
  | 'marked'
  /** The student marked it done in Unidock. Never saved here: see `Tick`. */
  | 'ticked'
  /** Begun and not handed in. */
  | 'draft';

/** An activity on Moodle that has, or could have, a deadline. */
export type Item = Readonly<{
  id: string;
  unitId: number;
  name: string;
  /** Moodle's name of the kind: assign, quiz, scorm… */
  module?: string;
  /** Its address on Moodle, without the site. */
  path?: string;
  /** Only when a list of the unit named it. */
  list?: ListSays;
  progress?: Progress;
  /** Its mark on Moodle is above 0. The mark itself is with the grades (P-26). */
  marked?: true;
  /** Whether Moodle keeps a completion for it. Missing when that is unknown. */
  tracked?: boolean;
}>;

/** The student marked an item done in Unidock, and when (P-26). */
export type Tick = Readonly<{ id: string; at: PointInTime }>;

export type SavedItem = Item &
  Readonly<{
    seenAt: PointInTime;
    /** The deadline it had before, and when Unidock saw the new one. */
    changed?: Readonly<{ from: PointInTime; at: PointInTime }>;
  }>;

/** One date found for an item, together with where it was found (D-05). */
export type FoundDate = Readonly<{
  id: string;
  itemId: string;
  source: 'calendar' | 'list';
  /**
   * `own`: set for this student. `extension`: more time given to this student,
   * which the lists do not show. `suggested`: when the teacher expects it to be
   * done; nothing is late after it.
   */
  kind: 'due' | 'own' | 'extension' | 'suggested';
  at: PointInTime;
}>;

export type SavedDate = FoundDate & Readonly<{ seenAt: PointInTime }>;

/** The last complete read, and the time span the calendar covered. */
export type LastRead = Readonly<{
  at: PointInTime;
  from: PointInTime;
  until: PointInTime;
}>;

export type Row = Readonly<{
  id: string;
  /** Of the unit it stands in; `moodle:0` when that is not known. */
  unitKey: UnitKey;
  /** The unit's code, or the page's name where there is none (P-03). */
  unit: string;
  /** The unit's name beside its code. Missing on pages that are no unit. */
  unitName?: string;
  name: string;
  /** Moodle's name of the kind. */
  module?: string;
  path?: string;
  /** Soonest first. More than one only when they disagree; the first counts. */
  dates: readonly PointInTime[];
  /** The student should look at the date on its site (P-20). */
  doubtful: boolean;
  /** Its site had it once and does not list it any more. */
  gone: boolean;
  /** Not open to the student yet. */
  closed: boolean;
  progress?: Progress;
  /** It has a mark, which counts once the deadline has passed (P-26). */
  marked?: true;
  /**
   * The student may mark it done, because Moodle does not say so: `mayTick`
   * tells whether that is now (P-26, P-27).
   */
  canTick?: 'always' | 'afterDeadline';
  suggested?: PointInTime;
  /** The deadline until a few days ago (S-04). */
  changedFrom?: PointInTime;
  /** Only of a lesson on Ed (P-32). All others are on Moodle. */
  lesson?: Readonly<{
    saved: SavedLesson;
    /** Ed's number of its course. */
    courseId: number;
    /** Before Moodle's first read no unit has a page to open it in. */
    onlyOnEd?: true;
    /** How many of its slides are done, where that is known. */
    share?: Readonly<{ done: number; all: number }>;
  }>;
}>;

/** Every row stands in one list, only `suggested` repeats some of them. */
export type DeadlineLists = Readonly<{
  check: readonly Row[];
  dated: readonly Row[];
  noDate: readonly Row[];
  done: readonly Row[];
  /** Not done, soonest suggested date first. */
  suggested: readonly Row[];
}>;

export type Saved = Readonly<{
  units: readonly SavedUnit[];
  items: readonly SavedItem[];
  dates: readonly SavedDate[];
  last: LastRead;
  /** The zone of the Moodle account, in which its pages write dates. */
  timeZone: string;
  /**
   * Units that were moved back since the last sync (P-18). What is saved of
   * them is old, so it is doubted, and its absence proves nothing.
   */
  waiting?: ReadonlySet<number>;
  ticks?: readonly Tick[];
}>;

/** What of a unit could not be read in the last sync, for the student (G-09). */
export type UnreadUnit = Readonly<{
  unit: string;
  /** The unit's page on Moodle. */
  path?: string;
  /** Ed's number of the course, when its lessons are what was not read. */
  onEd?: number;
  /** False when there may be items that Unidock does not know. */
  complete: boolean;
  items: readonly Readonly<{ id: string; name: string; path?: string }>[];
}>;

/** The kinds that have a list of their own in each unit. */
export const isListed = (module: string | undefined) =>
  module === 'assign' || module === 'quiz';

const isDone = (progress: Progress | undefined) =>
  progress !== undefined && progress !== 'draft';

type Outcome = Readonly<{
  dates: PointInTime[];
  doubtful?: boolean;
  gone?: boolean;
}>;

/** The student's own dates, if there are any, or else all of them (P-20). */
function ownFirst<T extends FoundDate>(dates: T[]): T[] {
  const own = dates.filter((date) => date.kind === 'own');
  return own.length > 0 ? own : dates;
}

/**
 * The deadline of one assignment or quiz, from every date found (D-11).
 *
 * More time given to the student wins, then the student's own date. The lists
 * show the date that holds for the student, so a general date in the calendar
 * beside it is no disagreement. Two dates that do disagree are both given.
 */
function deadline(
  item: SavedItem,
  unit: SavedUnit | undefined,
  all: SavedDate[],
  { last, timeZone, waiting }: Saved,
): Outcome {
  const distinct = (dates: readonly SavedDate[]) =>
    dates
      .map((date) => date.at)
      .sort((a, b) => a - b)
      .filter(
        (at, i, sorted) =>
          i === 0 ||
          !sameOnTheClock(at, sorted[i - 1] as PointInTime, timeZone),
      );

  const calendar = all.filter(
    (date) => date.source === 'calendar' && date.seenAt >= last.at,
  );
  const extension = calendar.filter((date) => date.kind === 'extension');
  if (extension.length > 0) {
    const dates = distinct(extension);
    return { dates, doubtful: dates.length > 1 };
  }
  const now = ownFirst(calendar);
  const listed = all.filter((date) => date.source === 'list');
  const asked = unit?.lists !== undefined && unit.lists.at >= last.at;
  const says = waiting?.has(item.unitId)
    ? 'unreadable'
    : item.list && item.seenAt >= last.at
      ? item.list
      : asked && !unit.lists?.complete
        ? 'unreadable'
        : undefined;

  switch (says) {
    case 'dated': {
      const agree = now.some((date) =>
        listed.some((other) => sameOnTheClock(date.at, other.at, timeZone)),
      );
      // Silence of the calendar is no contradiction: it can be filtered.
      return agree || now.length === 0
        ? { dates: distinct(listed) }
        : { dates: distinct([...listed, ...now]), doubtful: true };
    }
    case 'unreadable': {
      const known = [...listed, ...now];
      return {
        dates: distinct(known.length > 0 ? known : ownFirst(all)),
        doubtful: true,
      };
    }
    case 'noDate':
      return { dates: distinct(now), doubtful: now.length > 0 };
    default: {
      // Not in a list, or not open yet: only the calendar can tell.
      const dates = distinct(now);
      if (dates.length > 0 || says === 'closed')
        return { dates, doubtful: dates.length > 1 };
      // Nowhere any more. A deadline does not leave in silence.
      const lastSeen = Math.max(...all.map((date) => date.seenAt));
      const latest = all.filter((date) => date.seenAt === lastSeen);
      const best = latest.filter((date) => date.source === 'list');
      return {
        dates: distinct(best.length > 0 ? best : ownFirst(latest)),
        gone: true,
      };
    }
  }
}

function isGone(date: SavedDate, last: LastRead): boolean {
  const covered = date.at >= last.from && date.at < last.until;
  return covered && date.seenAt < last.at;
}

/**
 * Other kinds, such as SCORM or a forum, are only in the calendar. One can have
 * several deadlines, so each date is a row. A date that left the calendar stays,
 * marked as gone; only when its item has another date that is still listed, it
 * was moved, and the old one is left out.
 */
function calendarOnly(
  all: SavedDate[],
  last: LastRead,
  isWaiting: boolean,
): Outcome[] {
  if (isWaiting)
    return ownFirst(all).map((date) => ({ dates: [date.at], doubtful: true }));
  const listed = all.some((date) => date.seenAt >= last.at);
  return ownFirst(all)
    .map((date) => ({ dates: [date.at], gone: isGone(date, last) }))
    .filter(({ gone }) => !(gone && listed));
}

/** The item of a row: one with several dates has a row for each. */
export const itemOf = ({ id }: Row) => id.split('#', 1)[0] ?? id;

/** Of two dates the later one must have passed, and without one none has. */
const isPast = (dates: readonly PointInTime[], now: PointInTime) =>
  dates.length > 0 && dates.every((at) => at < now);

/** Whether the student may mark this done at this moment (P-26, P-27). */
export const mayTick = ({ canTick, dates }: Row, now: PointInTime) =>
  canTick === 'always' || (canTick === 'afterDeadline' && isPast(dates, now));

/**
 * When the student can say that this is done. Of all else Moodle says it: what
 * it tracks, and an assignment or quiz that can still be handed in.
 */
function tickable(
  item: Item | undefined,
  isGone: boolean | undefined,
): Row['canTick'] {
  if (isGone) return 'always';
  if (item?.tracked !== false) return undefined;
  return isListed(item.module) ? 'afterDeadline' : 'always';
}

/**
 * Whether what the student said still holds. An assignment or quiz whose
 * deadline was moved to after the press is open again. So is what had left
 * Moodle and is listed there again, where Moodle can say itself that it is done.
 */
function isTicked(
  tick: Tick | undefined,
  item: SavedItem | undefined,
  dates: readonly SavedDate[],
  deadlines: readonly PointInTime[],
): boolean {
  if (!tick) return false;
  const can = tickable(item, false);
  if (can === 'always' || (can && isPast(deadlines, tick.at))) return true;
  const seen = dates.map((date) => date.seenAt);
  if (item?.list) seen.push(item.seenAt);
  return seen.every((at) => at <= tick.at);
}

/** For so long a new date says which one it replaced (S-04). */
export const NEWS = 7 * 24 * 60 * 60 * 1000;

const bySoonest = (a: Row, b: Row) =>
  (a.dates[0] ?? 0) - (b.dates[0] ?? 0) || a.id.localeCompare(b.id);

const empty = () => ({
  check: [] as Row[],
  dated: [] as Row[],
  noDate: [] as Row[],
  done: [] as Row[],
  suggested: [] as Row[],
});

/** Puts each row into the one list it stands in. */
function sortInto(lists: ReturnType<typeof empty>, rows: readonly Row[]) {
  for (const one of rows) {
    if (isDone(one.progress)) lists.done.push(one);
    else if (one.doubtful) lists.check.push(one);
    else if (one.dates.length > 0) lists.dated.push(one);
    // Without a date and gone from its site, there is nothing to miss.
    else if (!one.gone) lists.noDate.push(one);
  }
}

function inOrder(lists: ReturnType<typeof empty>): DeadlineLists {
  for (const list of [lists.check, lists.dated, lists.noDate])
    list.sort(bySoonest);
  lists.done.sort((a, b) => bySoonest(b, a));
  lists.suggested.sort((a, b) => (a.suggested ?? 0) - (b.suggested ?? 0));
  return lists;
}

/** The same lists with the lessons of Ed among them (P-32). */
export function withLessons(
  /** Missing as long as Moodle was never read. */
  moodle: DeadlineLists | undefined,
  rows: readonly Row[],
): DeadlineLists {
  const lists = empty();
  if (moodle)
    for (const name of Object.keys(lists) as (keyof DeadlineLists)[])
      lists[name].push(...moodle[name]);
  sortInto(lists, rows);
  return inOrder(lists);
}

/** "ABC1234 - Boats" beside the code ABC1234 is "Boats". */
export function withoutCode(name: string, code: string): string {
  const codes = code.split('/');
  const words = name.split(/[\s/_:|–—-]+/);
  const first = words.findIndex((word) => word && !codes.includes(word));
  const start = first < 0 ? '' : (words[first] ?? '');
  return start && first > 0 ? name.slice(name.indexOf(start)) : name;
}

/** Works out every deadline anew from what is saved. Changes nothing. */
export function deadlineLists(saved: Saved): DeadlineLists {
  const { units, items, dates, last, waiting } = saved;
  const unitById = new Map(units.map((unit) => [unit.id, unit]));
  const itemById = new Map(items.map((item) => [item.id, item]));
  const datesOf = Map.groupBy(dates, (date) => date.itemId);
  const tickOf = new Map(saved.ticks?.map((tick) => [tick.id, tick]));

  const lists = empty();
  // An item without a record still has its date shown, without a name.
  for (const itemId of new Set([...itemById.keys(), ...datesOf.keys()])) {
    const item = itemById.get(itemId);
    const unit = item && unitById.get(item.unitId);
    const found = datesOf.get(itemId) ?? [];
    const real = found.filter((date) => date.kind !== 'suggested');
    // Moodle drops a suggestion once it is followed, so an old one is over.
    const suggested = found.find(
      (date) => date.kind === 'suggested' && date.seenAt >= last.at,
    );
    const tick = tickOf.get(itemId);
    const row = (outcome: Outcome, id = itemId): Row => {
      // What Moodle says is done needs no word of the student.
      const progress =
        !isDone(item?.progress) && isTicked(tick, item, real, outcome.dates)
          ? 'ticked'
          : item?.progress;
      const canTick = isDone(progress)
        ? undefined
        : tickable(item, outcome.gone);
      return {
        id,
        unitKey: `moodle:${item?.unitId ?? 0}`,
        unit: unit?.code ?? unit?.name ?? '',
        ...(unit?.code ? { unitName: withoutCode(unit.name, unit.code) } : {}),
        name: item?.name ?? '',
        ...(item?.module ? { module: item.module } : {}),
        ...(item?.path ? { path: item.path } : {}),
        dates: outcome.dates,
        doubtful: outcome.doubtful ?? false,
        gone: outcome.gone ?? false,
        closed: item?.list === 'closed',
        ...(progress ? { progress } : {}),
        ...(canTick ? { canTick } : {}),
        ...(item?.marked ? { marked: true } : {}),
        ...(suggested ? { suggested: suggested.at } : {}),
        ...(item?.changed && last.at - item.changed.at < NEWS
          ? { changedFrom: item.changed.from }
          : {}),
      };
    };

    const rows =
      item && isListed(item.module)
        ? real.length > 0 || item.list
          ? [row(deadline(item, unit, real, saved))]
          : []
        : calendarOnly(
            real,
            last,
            waiting?.has(item?.unitId ?? 0) ?? false,
          ).map((outcome, i) =>
            row(outcome, i === 0 ? itemId : `${itemId}#${i}`),
          );
    sortInto(lists, rows);
    const first = rows[0] ?? row({ dates: [] });
    if (suggested && !isDone(first.progress)) lists.suggested.push(first);
  }
  return inOrder(lists);
}

/**
 * The lists as they are at this moment: work with a mark is done once its
 * deadline has passed (P-26). Before that a mark says nothing, because a package
 * that is half done can have one. Of two dates the later one must have passed,
 * and work without a date stays where it is.
 */
export function asOf(lists: DeadlineLists, now: PointInTime): DeadlineLists {
  const counts = ({ marked, dates }: Row) =>
    marked === true && isPast(dates, now);
  const over = [...lists.check, ...lists.dated].filter(counts);
  if (over.length === 0) return lists;
  const ids = new Set(over.map(({ id }) => id));
  const open = (rows: readonly Row[]) => rows.filter(({ id }) => !ids.has(id));
  return {
    check: open(lists.check),
    dated: open(lists.dated),
    noDate: lists.noDate,
    done: [
      ...lists.done,
      ...over.map((row): Row => ({ ...row, progress: 'marked' })),
    ].sort((a, b) => bySoonest(b, a)),
    suggested: open(lists.suggested),
  };
}

/**
 * The result of the check, turned round: every assignment and quiz of a unit
 * that was asked for is read, gone, or named here (P-21).
 */
export function unreadUnits({
  units,
  items,
  last,
  waiting,
}: Pick<Saved, 'units' | 'items' | 'last' | 'waiting'>): UnreadUnit[] {
  const unread: UnreadUnit[] = [];
  for (const { id, code, name, lists } of units) {
    const page = { unit: code ?? name, path: `/course/view.php?id=${id}` };
    if (waiting?.has(id)) {
      // Nothing failed: it was not asked for yet.
      unread.push({ ...page, complete: false, items: [] });
      continue;
    }
    if (!lists || lists.at < last.at) continue;
    const failed = items.filter(
      (item) =>
        item.unitId === id &&
        isListed(item.module) &&
        (item.seenAt >= last.at && item.list
          ? item.list === 'unreadable'
          : !lists.complete),
    );
    if (lists.complete && failed.length === 0) continue;
    unread.push({
      ...page,
      complete: lists.complete,
      items: failed.map((item) => ({
        id: item.id,
        name: item.name,
        ...(item.path ? { path: item.path } : {}),
      })),
    });
  }
  return unread.sort((a, b) => a.unit.localeCompare(b.unit));
}

/**
 * A list that had entries and is suddenly empty counts as a failed read, not
 * as "nothing there" (P-21).
 */
export function suddenlyEmpty(before: number, now: number): boolean {
  return before > 0 && now === 0;
}

/**
 * Which items have another deadline than before, with the old one. Only where
 * both are certain: one date, and no doubt about it.
 */
export function changedDeadlines(
  before: Saved,
  after: Saved,
): Map<string, PointInTime> {
  const certain = (saved: Saved) => {
    const { check, dated, noDate, done } = deadlineLists(saved);
    const all = [...check, ...dated, ...noDate, ...done];
    // An item with several deadlines has rows such as "id#1".
    const several = new Set(
      all
        .filter(({ id }) => id.includes('#'))
        .map(({ id }) => id.split('#')[0]),
    );
    return new Map(
      all.flatMap(({ id, dates, doubtful, gone }) => {
        const [at] = dates;
        const sure = !doubtful && !gone && !several.has(id);
        return at !== undefined && sure ? [[id, at] as const] : [];
      }),
    );
  };
  const old = certain(before);
  const changed = new Map<string, PointInTime>();
  for (const [id, at] of certain(after)) {
    const from = old.get(id);
    if (from !== undefined && !sameOnTheClock(from, at, after.timeZone))
      changed.set(id, from);
  }
  return changed;
}
