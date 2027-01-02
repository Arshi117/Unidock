import {
  type FoundDate,
  type Item,
  type LastRead,
  type Saved,
  type SavedUnit,
  withoutCode,
} from './deadlines';
import type { PointInTime } from './time';

/**
 * How the student sorts units (P-18). What always holds:
 * - A unit without a move is in "This semester", so nothing new is missed.
 * - Only a press moves a unit: a sync never writes a move.
 * - Of a completed unit nothing is shown, counted or asked for, and nothing is
 *   deleted or overwritten.
 * - A unit that was moved back counts as not read until it has been (H-03).
 */
export type Group = 'semester' | 'completed';

export type Site = 'moodle' | 'ed';

/**
 * A unit across all sites: the site, with the site's number of the course. One
 * that is on both has the key of its Moodle course.
 */
export type UnitKey = `${Site}:${number}`;
export const moodleUnit = (id: number): UnitKey => `moodle:${id}`;
export const edUnit = (id: number): UnitKey => `ed:${id}`;

/** A course as Ed writes it. */
export type EdCourse = Readonly<{
  /** Ed's number of the course. */
  id: number;
  /** What stands in Ed's field for the code: "ABC1234", "ABC1234 S2 2026"… */
  written: string;
  name: string;
  /** Such as "Semester 2". */
  session: string;
  year: string;
  /** The unit code in it, "ABC1234/ABC5678" for two units. Not always there. */
  code?: string;
}>;

/** The last move of a unit. */
export type Move = Readonly<{ id: UnitKey; to: Group; at: PointInTime }>;

export type Moves = ReadonlyMap<UnitKey, Move>;
export const byUnit = (moves: readonly Move[]): Moves =>
  new Map(moves.map((move) => [move.id, move]));

export const isCompleted = (moves: Moves, unitId: number) =>
  moves.get(moodleUnit(unitId))?.to === 'completed';

/** Moved back after `since`, or in the same moment. */
const isBackSince = (moves: Moves, unitId: number, since: PointInTime) => {
  const move = moves.get(moodleUnit(unitId));
  return move?.to === 'semester' && move.at >= since;
};

/** Moved back, and not among what the last sync asked for. */
export const isWaiting = (
  { id, lists }: SavedUnit,
  moves: Moves,
  last: Pick<LastRead, 'at'>,
) => isBackSince(moves, id, last.at) && !(lists && lists.at >= last.at);

type Records<
  U extends SavedUnit,
  I extends Item,
  D extends FoundDate,
> = Readonly<{ units: readonly U[]; items: readonly I[]; dates: readonly D[] }>;

function withoutUnits<U extends SavedUnit, I extends Item, D extends FoundDate>(
  { units, items, dates }: Records<U, I, D>,
  out: (unitId: number) => boolean,
) {
  const left = new Set(
    items.filter((item) => out(item.unitId)).map((item) => item.id),
  );
  return {
    units: units.filter((unit) => !out(unit.id)),
    items: items.filter((item) => !left.has(item.id)),
    // A date whose item is not known stays: it must not vanish in silence.
    dates: dates.filter((date) => !left.has(date.itemId)),
  };
}

export const withoutCompleted = <
  U extends SavedUnit,
  I extends Item,
  D extends FoundDate,
>(
  records: Records<U, I, D>,
  moves: Moves,
) => withoutUnits(records, (id) => isCompleted(moves, id));

/** What Deadlines, its filter and the icon are made from. */
export function thisSemester(saved: Saved, moves: Moves): Saved {
  const waiting = saved.units
    .filter((unit) => isWaiting(unit, moves, saved.last))
    .map((unit) => unit.id);
  return {
    ...saved,
    ...withoutCompleted(saved, moves),
    waiting: new Set(waiting),
  };
}

/**
 * What a sync that began at `at` may save. The calendar names every unit, so
 * completed ones are taken out. So are those moved back too late for this sync:
 * it has only their calendar, which would replace what their lists said.
 */
export function toSave<
  U extends SavedUnit,
  I extends Item,
  D extends FoundDate,
>(found: Records<U, I, D>, moves: Moves, at: PointInTime) {
  const asked = new Set(
    found.units.filter((unit) => unit.lists).map((unit) => unit.id),
  );
  return withoutUnits(
    found,
    (id) =>
      isCompleted(moves, id) || (isBackSince(moves, id, at) && !asked.has(id)),
  );
}

const CODE = /(?<![A-Za-z0-9])[A-Z]{3}\d{4}(?!\d)/g;
const TERM =
  /(?<![A-Za-z0-9])(?:s(?:em(?:ester)?)?[ _-]*([12])|(summer|winter)|(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?))(?![A-Za-z0-9])/gi;
const YEAR = /(?<!\d)20\d\d(?!\d)/g;

const only = (found: Iterable<string>) => {
  const [first, ...others] = new Set(found);
  return others.length === 0 ? first : undefined;
};
const terms = (text: string) =>
  [...text.replace(CODE, ' ').matchAll(TERM)].map(([, number, season, month]) =>
    (number ?? season ?? month?.slice(0, 3) ?? '').toLowerCase(),
  );

/** "2 2026" for "ABC1234 Boats - S2 2026". Undefined when it is not clear. */
export function semester(text: string): string | undefined {
  // The digits of a unit code can look like a year.
  const year = only(text.replace(CODE, ' ').match(YEAR) ?? []);
  const term = only(terms(text));
  return year && term ? `${term} ${year}` : undefined;
}

/**
 * Teachers write the semester into the code, and that is right where Ed's own
 * field for it says something else (looked at 2026-12-27). Where neither names
 * one, as with "SSB" and the campus, the name of the course does (2027-01-02).
 */
function edSemester({ written, session, year, name }: EdCourse) {
  const named = [written, session, name].map(terms);
  const term = only(named.find((found) => found.length > 0) ?? []);
  return term && year.match(YEAR) ? `${term} ${year}` : undefined;
}

const shareCode = (a: string, b: string) =>
  a.split('/').some((code) => b.split('/').includes(code));

/**
 * Which Ed course belongs to which Moodle course: the same unit code and the
 * same semester (P-03). Only where each has exactly one that fits: a wrong
 * match would mix two units, a missing one only lists a unit twice.
 */
export function matches<C extends EdCourse>(
  units: readonly SavedUnit[],
  courses: readonly C[],
): ReadonlyMap<number, C> {
  const pairs = courses.flatMap((course) =>
    units
      .filter(({ code, name }) => {
        const when = semester(name);
        return (
          code !== undefined &&
          course.code !== undefined &&
          shareCode(code, course.code) &&
          when !== undefined &&
          when === edSemester(course)
        );
      })
      .map((unit) => ({ unit, course })),
  );
  return new Map(
    pairs
      .filter(
        ({ unit, course }) =>
          pairs.filter((one) => one.unit === unit || one.course === course)
            .length === 1,
      )
      .map(({ unit, course }) => [unit.id, course]),
  );
}

/**
 * A unit that is on both sites has one group, whichever of its two the student
 * moved, before or after they were matched: the later press counts (P-03).
 */
export function joinMoves(
  moves: Moves,
  units: readonly SavedUnit[],
  courses: readonly EdCourse[],
): Moves {
  const joined = new Map(moves);
  for (const [id, course] of matches(units, courses)) {
    const keys = [moodleUnit(id), edUnit(course.id)];
    const [last] = keys
      .flatMap((key) => moves.get(key) ?? [])
      .sort((a, b) => b.at - a.at);
    if (last) for (const key of keys) joined.set(key, { ...last, id: key });
  }
  return joined;
}

/** The records of one unit, on each site that it is on. */
export type Found<C extends EdCourse> = Readonly<{
  unit?: SavedUnit;
  course?: C;
}>;

/**
 * The unit with this key, whichever of its two sites the key is of. Undefined
 * when there is none, and for Moodle pages that are no unit (P-03).
 */
export function findUnit<C extends EdCourse>(
  key: UnitKey,
  units: readonly SavedUnit[],
  courses: readonly C[],
): Found<C> | undefined {
  const pair = [...matches(units, courses)].find(
    ([id, { id: onEd }]) => moodleUnit(id) === key || edUnit(onEd) === key,
  );
  const unit = units.find(({ id }) =>
    pair ? id === pair[0] : moodleUnit(id) === key,
  );
  const course = pair?.[1] ?? courses.find(({ id }) => edUnit(id) === key);
  if (!course && !unit?.code) return undefined;
  return { ...(unit ? { unit } : {}), ...(course ? { course } : {}) };
}

/** A unit as it stands on the page Manage units (S-11). */
export type SortedUnit = Readonly<{
  id: UnitKey;
  code: string;
  name: string;
  /** Where it was found. */
  on: readonly Site[];
  /** Ed's number of the course, when it is there. */
  onEd?: number;
  /** When its assignments and quizzes were last asked for. */
  updated?: PointInTime;
}>;

/** A page on the student's Moodle that is no unit, such as a student hub. */
export type OtherPage = Readonly<{
  /** Moodle's number of the course. */
  id: number;
  name: string;
}>;

/**
 * The student's Moodle pages without a unit code (P-03). They stand under
 * Student support and not among the units.
 */
export const otherPages = (units: readonly SavedUnit[]): OtherPage[] =>
  units
    .filter(({ code }) => !code)
    .map(({ id, name }) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);

/**
 * Every unit once, in its group. Moodle pages without a unit code are no units
 * and cannot be sorted (P-03). Ed has no such pages, so each course is a unit.
 */
export function sortedUnits(
  units: readonly SavedUnit[],
  moves: Moves,
  courses: readonly EdCourse[] = [],
): Record<Group, SortedUnit[]> {
  const matched = matches(units, courses);
  const groups: Record<Group, SortedUnit[]> = { semester: [], completed: [] };
  for (const { id, code, name, lists } of units) {
    if (!code) continue;
    const course = matched.get(id);
    groups[isCompleted(moves, id) ? 'completed' : 'semester'].push({
      id: moodleUnit(id),
      code,
      name: withoutCode(name, code),
      ...(course
        ? { on: ['moodle', 'ed'] as const, onEd: course.id }
        : { on: ['moodle'] as const }),
      ...(lists ? { updated: lists.at } : {}),
    });
  }
  const taken = new Set(matched.values());
  for (const course of courses) {
    if (taken.has(course)) continue;
    const id = edUnit(course.id);
    const code = course.code ?? course.written;
    groups[moves.get(id)?.to ?? 'semester'].push({
      id,
      code,
      name: withoutCode(course.name, code),
      on: ['ed'],
      onEd: course.id,
    });
  }
  for (const group of Object.values(groups))
    group.sort(
      (a, b) =>
        a.code.localeCompare(b.code) ||
        a.name.localeCompare(b.name) ||
        a.id.localeCompare(b.id),
    );
  return groups;
}
