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
 * - Only a press moves a unit: a sync never writes a move (`store/units.ts`).
 * - Of a completed unit nothing is shown, counted or asked for, and nothing is
 *   deleted or overwritten.
 * - A unit that was moved back counts as not read until it has been (H-03).
 */
export type Group = 'semester' | 'completed';

/** A unit across all sites: the site, with the site's number of the course. */
export type UnitKey = `moodle:${number}`;
export const moodleUnit = (id: number): UnitKey => `moodle:${id}`;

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

/** A unit as it stands on the page Manage units (S-11). */
export type SortedUnit = Readonly<{
  id: UnitKey;
  code: string;
  name: string;
  /** When its assignments and quizzes were last asked for. */
  updated?: PointInTime;
}>;

/** Pages without a unit code are no units and cannot be sorted (P-03). */
export function sortedUnits(
  units: readonly SavedUnit[],
  moves: Moves,
): Record<Group, SortedUnit[]> {
  const groups: Record<Group, SortedUnit[]> = { semester: [], completed: [] };
  for (const { id, code, name, lists } of units) {
    if (!code) continue;
    groups[isCompleted(moves, id) ? 'completed' : 'semester'].push({
      id: moodleUnit(id),
      code,
      name: withoutCode(name, code),
      ...(lists ? { updated: lists.at } : {}),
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
