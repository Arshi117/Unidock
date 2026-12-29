import { asOf, type DeadlineLists, type Row } from './deadlines';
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

export function inBoxes(
  read: DeadlineLists,
  now: PointInTime,
  zone: string,
  /** Only this unit's. */
  unitId?: number,
): Boxes {
  const lists = asOf(read, now);
  const mine = (rows: readonly Row[]) =>
    unitId === undefined ? rows : rows.filter((row) => row.unitId === unitId);
  const stillShown = (row: Row) =>
    isHandedIn(row) && !row.doubtful && first(row) >= now;

  const open = mine(lists.dated);
  const coming = open.filter((row) => first(row) >= now);
  const [next, ...others] = coming;
  const rest = [...others, ...mine(lists.done).filter(stillShown)].sort(
    (a, b) => first(a) - first(b),
  );
  const week = (row: Row) => weeksFrom(now, first(row), zone);
  return {
    ...(next ? { next } : {}),
    overdue: open.filter((row) => first(row) < now).reverse(),
    check: mine(lists.check),
    thisWeek: rest.filter((row) => week(row) === 0),
    nextWeek: rest.filter((row) => week(row) === 1),
    later: rest.filter((row) => week(row) > 1),
    noDate: mine(lists.noDate),
    suggested: mine(lists.suggested),
    done: mine(lists.done).filter((row) => !stillShown(row)),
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
