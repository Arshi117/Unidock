import { asOf, type DeadlineLists, type Row } from './deadlines';
import { isSoon } from './schedule';
import { type PointInTime, pointInTime, weeksFrom } from './time';

/** The Deadlines page: each deadline stands in one box only (S-04). */
export type Boxes = Readonly<{
  /** The soonest one that is still to be handed in. */
  next?: Row;
  /** Latest first, so what was missed last does not hide behind old work. */
  overdue: readonly Row[];
  check: readonly Row[];
  /** From now on, as the next two. Handed-in work stays until its date. */
  thisWeek: readonly Row[];
  nextWeek: readonly Row[];
  later: readonly Row[];
  noDate: readonly Row[];
  suggested: readonly Row[];
  done: readonly Row[];
}>;

/** Handed in, and only waiting for Moodle to count it as done (P-15). */
export const isHandedIn = (row: Row) => row.progress === 'submitted';

const first = (row: Row) => row.dates[0] ?? pointInTime(0);

/** What Deadlines and Today have in common, so that they never disagree. */
function sorted(read: DeadlineLists, now: PointInTime, unitId?: number) {
  const lists = asOf(read, now);
  const mine = (rows: readonly Row[]) =>
    unitId === undefined ? rows : rows.filter((row) => row.unitId === unitId);
  const stillShown = (row: Row) =>
    isHandedIn(row) && !row.doubtful && first(row) >= now;

  const dated = mine(lists.dated);
  const done = mine(lists.done);
  return {
    overdue: dated.filter((row) => first(row) < now).reverse(),
    check: mine(lists.check),
    open: dated.filter((row) => first(row) >= now),
    handedIn: done.filter(stillShown),
    noDate: mine(lists.noDate),
    suggested: mine(lists.suggested),
    done: done.filter((row) => !stillShown(row)),
  };
}

const byDate = (rows: readonly Row[]) =>
  rows.toSorted((a, b) => first(a) - first(b));

export function inBoxes(
  read: DeadlineLists,
  now: PointInTime,
  zone: string,
  /** Only this unit's. */
  unitId?: number,
): Boxes {
  const { open, handedIn, ...boxes } = sorted(read, now, unitId);
  const [next, ...others] = open;
  const rest = byDate([...others, ...handedIn]);
  const week = (row: Row) => weeksFrom(now, first(row), zone);
  return {
    ...boxes,
    ...(next ? { next } : {}),
    thisWeek: rest.filter((row) => week(row) === 0),
    nextWeek: rest.filter((row) => week(row) === 1),
    later: rest.filter((row) => week(row) > 1),
  };
}

export type Today = Pick<Boxes, 'overdue' | 'check'> &
  Readonly<{
    /** Of the next seven days, soonest first, with what is handed in. */
    coming: readonly Row[];
  }>;

/** The timeline of Today (S-03): the same days as the number on the icon. */
export function onToday(read: DeadlineLists, now: PointInTime): Today {
  const { overdue, check, open, handedIn } = sorted(read, now);
  const coming = byDate([...open, ...handedIn]);
  return {
    overdue,
    check,
    coming: coming.filter((row) => isSoon(first(row), now)),
  };
}

export type UnitChoice = Readonly<{
  id: number;
  unit: string;
  name?: string;
  /** How many rows are still to be looked at. */
  open: number;
}>;

/** The units that have anything on the page, units first, then other pages. */
export function unitChoices(
  read: DeadlineLists,
  now: PointInTime,
): UnitChoice[] {
  const lists = asOf(read, now);
  const open = [...lists.check, ...lists.dated, ...lists.noDate];
  // One that is only suggested stands in no other list.
  const all = [...open, ...lists.done, ...lists.suggested];
  const byUnit = Map.groupBy(
    all.filter((row) => row.unit),
    (row) => row.unitId,
  );
  return [...byUnit]
    .map(([id, [row]]) => ({
      id,
      unit: row?.unit ?? '',
      ...(row?.unitName ? { name: row.unitName } : {}),
      open: open.filter((one) => one.unitId === id).length,
    }))
    .sort(
      (a, b) =>
        Number(!a.name) - Number(!b.name) || a.unit.localeCompare(b.unit),
    );
}
