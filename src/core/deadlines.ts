import type { PointInTime } from './time';

export type Unit = Readonly<{
  /** Moodle's number of the course. */
  id: number;
  name: string;
  /** Missing on Moodle pages that are no unit, such as a hub (P-03). */
  code?: string;
}>;

/** An activity on Moodle that has a deadline. */
export type Item = Readonly<{ id: string; unitId: number; name: string }>;

/** One date found for an item, together with where it was found (D-05). */
export type FoundDate = Readonly<{
  id: string;
  itemId: string;
  source: 'calendar';
  at: PointInTime;
}>;

export type SavedDate = FoundDate & Readonly<{ seenAt: PointInTime }>;

/** The last complete read, and the time span it covered. */
export type LastRead = Readonly<{
  at: PointInTime;
  from: PointInTime;
  until: PointInTime;
}>;

export type Row = Readonly<{
  id: string;
  unit: string;
  name: string;
  at: PointInTime;
  /** Moodle's calendar had it once and does not list it any more. */
  gone: boolean;
}>;

function isGone(date: SavedDate, last: LastRead): boolean {
  const covered = date.at >= last.from && date.at < last.until;
  return covered && date.seenAt < last.at;
}

/**
 * The plain list: one row for each date found, soonest first.
 *
 * A date that left the calendar stays, marked as gone, so that a deadline never
 * disappears silently (D-11). Only when its item has another date that is still
 * listed, it was moved, and the old date is left out.
 */
export function deadlineRows(
  units: readonly Unit[],
  items: readonly Item[],
  dates: readonly SavedDate[],
  last: LastRead,
): Row[] {
  const unitById = new Map(units.map((unit) => [unit.id, unit]));
  const itemById = new Map(items.map((item) => [item.id, item]));
  const listed = new Set(
    dates.filter((date) => date.seenAt >= last.at).map((date) => date.itemId),
  );
  return dates
    .map((date) => ({ date, gone: isGone(date, last) }))
    .filter(({ date, gone }) => !(gone && listed.has(date.itemId)))
    .map(({ date, gone }) => {
      const item = itemById.get(date.itemId);
      const unit = item && unitById.get(item.unitId);
      return {
        id: date.id,
        unit: unit?.code ?? unit?.name ?? '',
        name: item?.name ?? '',
        at: date.at,
        gone,
      };
    })
    .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
}

/**
 * A list that had entries and is suddenly empty counts as a failed read, not
 * as "nothing there" (P-21).
 */
export function suddenlyEmpty(before: number, now: number): boolean {
  return before > 0 && now === 0;
}
