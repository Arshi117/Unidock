import { describe, expect, test } from 'vitest';
import {
  deadlineLists,
  type FoundDate,
  type Saved,
  type SavedDate,
  type SavedItem,
  type SavedUnit,
  unreadUnits,
} from './deadlines';
import { pointInTime } from './time';
import {
  byUnit,
  type Group,
  isWaiting,
  moodleUnit,
  sortedUnits,
  thisSemester,
  toSave,
} from './units';

const day = (n: number) => pointInTime(Date.UTC(2026, 10, n));
const LAST = day(15);
const last = { at: LAST, from: day(1), until: day(30) };
const moved = (unitId: number, to: Group, at = day(14)) =>
  byUnit([{ id: moodleUnit(unitId), to, at }]);
const NONE = byUnit([]);

const boats: SavedUnit = {
  id: 1,
  name: 'ABC1234 - Boats',
  code: 'ABC1234',
  lists: { at: LAST, complete: true },
};
const knots: SavedUnit = { ...boats, id: 2, name: 'Knots', code: 'ABC1000' };
const lounge: SavedUnit = { id: 3, name: 'Lounge' };

const item = (id: string, unitId: number, module = 'assign'): SavedItem => ({
  id,
  unitId,
  name: id,
  module,
  seenAt: LAST,
  ...(module === 'assign' ? { list: 'dated' as const } : {}),
});
const due = (itemId: string, at: number, more = {}): SavedDate => ({
  id: `list:${itemId}`,
  itemId,
  source: 'list',
  kind: 'due',
  at: day(at),
  seenAt: LAST,
  ...more,
});
const saved: Saved = {
  units: [boats, knots, lounge],
  items: [item('essay', 1), item('map', 2), item('safety', 3, 'scorm')],
  dates: [
    due('essay', 18),
    due('map', 19),
    due('safety', 20, { source: 'calendar' }),
    due('nameless', 21, { source: 'calendar' }),
  ],
  last,
  timeZone: 'UTC',
};
const names = (of: Saved) =>
  Object.fromEntries(
    Object.entries(deadlineLists(of))
      .filter(([, rows]) => rows.length > 0)
      .map(([list, rows]) => [list, rows.map((row) => row.id)]),
  );

describe('the two groups', () => {
  test('a new unit is in this semester; a page without a code in neither', () => {
    const { semester, completed } = sortedUnits(saved.units, NONE);
    expect(semester).toEqual([
      { id: 'moodle:2', code: 'ABC1000', name: 'Knots', updated: LAST },
      { id: 'moodle:1', code: 'ABC1234', name: 'Boats', updated: LAST },
    ]);
    expect(completed).toEqual([]);
  });

  test('a unit stands where it was moved to last', () => {
    const at = (to: Group) =>
      sortedUnits(saved.units, moved(1, to)).completed.map(({ code }) => code);
    expect(at('completed')).toEqual(['ABC1234']);
    expect(at('semester')).toEqual([]);
  });
});

describe('a completed unit', () => {
  test('has a deadline next week that appears nowhere', () => {
    expect(names(thisSemester(saved, NONE)).dated).toContain('essay');
    const left = thisSemester(saved, moved(1, 'completed'));
    expect(names(left)).toEqual({ dated: ['map', 'safety', 'nameless'] });
    expect(left.units).not.toContain(boats);
  });

  test('is not named as unread, however it was read last', () => {
    const partly = { ...boats, lists: { at: LAST, complete: false } };
    const units = { ...saved, units: [partly, knots] };
    expect(unreadUnits(units)).toHaveLength(1);
    const left = thisSemester(units, moved(1, 'completed'));
    expect(unreadUnits(left)).toEqual([]);
  });
});

describe('a unit that was moved back', () => {
  const OLD = { seenAt: day(10) };
  const old: Saved = {
    ...saved,
    units: [{ ...boats, lists: { at: day(10), complete: true } }, knots],
    items: [
      { ...item('essay', 1), ...OLD },
      { ...item('course', 1, 'scorm'), ...OLD },
      { ...item('handedIn', 1), ...OLD, progress: 'submitted' },
    ],
    dates: [
      due('essay', 18, OLD),
      due('course', 19, { ...OLD, source: 'calendar' }),
      due('handedIn', 12, OLD),
    ],
  };

  test('counts as not read, and its old dates are doubted, not called gone', () => {
    const back = thisSemester(old, moved(1, 'semester', day(16)));
    expect(names(back)).toEqual({
      check: ['essay', 'course'],
      done: ['handedIn'],
    });
    expect(deadlineLists(back).check.some((row) => row.gone)).toBe(false);
    expect(unreadUnits(back)).toEqual([
      {
        unit: 'ABC1234',
        path: '/course/view.php?id=1',
        complete: false,
        items: [],
      },
    ]);
  });

  test('waits only until a later sync, also when Moodle has dropped it', () => {
    const [unit = boats] = old.units;
    expect(isWaiting(unit, moved(1, 'semester', day(16)), last)).toBe(true);
    expect(isWaiting(unit, moved(1, 'semester', day(14)), last)).toBe(false);
    expect(isWaiting(unit, NONE, last)).toBe(false);
    // Moved there and back between two syncs: nothing was missed.
    expect(isWaiting(boats, moved(1, 'semester', day(16)), last)).toBe(false);
  });
});

describe('what a sync may save', () => {
  const found = {
    units: [boats, { id: 2, name: 'Knots', code: 'ABC1000' }, lounge],
    items: saved.items,
    dates: saved.dates as readonly FoundDate[],
  };
  const units = (...given: Parameters<typeof moved>) =>
    toSave(found, moved(...given), LAST).units.map(({ id }) => id);

  test('is nothing of a completed unit, though the calendar names it', () => {
    const { items, dates } = toSave(found, moved(2, 'completed'), LAST);
    expect(units(2, 'completed')).toEqual([1, 3]);
    expect(items.map(({ id }) => id)).toEqual(['essay', 'safety']);
    expect(dates).toHaveLength(3);
  });

  test('is nothing of a unit moved back too late to be asked for', () => {
    expect(units(2, 'semester', day(16))).toEqual([1, 3]);
    // Moved back before, or asked for in time.
    expect(units(2, 'semester', day(14))).toEqual([1, 2, 3]);
    expect(units(1, 'semester', day(16))).toEqual([1, 2, 3]);
  });
});
