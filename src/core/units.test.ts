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
  type EdCourse,
  findUnit,
  type Group,
  isWaiting,
  joinMoves,
  matches,
  moodleUnit,
  otherPages,
  semester,
  sortedUnits,
  thisSemester,
  toSave,
  type UnitKey,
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
      {
        id: 'moodle:2',
        code: 'ABC1000',
        name: 'Knots',
        on: ['moodle'],
        updated: LAST,
      },
      {
        id: 'moodle:1',
        code: 'ABC1234',
        name: 'Boats',
        on: ['moodle'],
        updated: LAST,
      },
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

describe('a Moodle course and an Ed course', () => {
  const unit = (id: number, name: string, code?: string): SavedUnit => ({
    id,
    name,
    ...(code ? { code } : {}),
  });
  const course = (
    id: number,
    written: string,
    more: Partial<EdCourse> = {},
  ): EdCourse => ({
    id,
    written,
    name: 'Boats',
    session: 'Semester 2',
    year: '2026',
    code: 'ABC1234',
    ...more,
  });
  const S1 = unit(1, 'ABC1234 Boats - S1 2026', 'ABC1234');
  const S2 = unit(2, 'ABC1234 Boats - S2 2026', 'ABC1234');
  const pairs = (units: SavedUnit[], ...courses: EdCourse[]) =>
    [...matches(units, courses)].map(([id, { id: onEd }]) => [id, onEd]);

  test.each([
    ['ABC1234 Boats - S2 2026', '2 2026'],
    ['ABC1234 Boats - MUM S1 2025', '1 2025'],
    ['ABC1234 Boats - Semester 1 2025', '1 2025'],
    ['ABC1234 Boats - Summer sem 2024', 'summer 2024'],
    ['ABC1234 Boats - MUM OCT 2024', 'oct 2024'],
    ['ABC1234 Boats - October 2024', 'oct 2024'],
    ['ABC2024 Boats - S1 2025', '1 2025'],
    // Not clear, so nothing is claimed.
    ['ABC1234 Boats', undefined],
    ['ABC1234 Boats 2026', undefined],
    ['ABC1234 Boats - S1 S2 2026', undefined],
    ['ABC1234 Boats - S1 2025/2026', undefined],
    ['ABC1234 Marine boats, stage 2, 2026', undefined],
  ])('%s is in %s', (name, when) => {
    expect(semester(name)).toBe(when);
  });

  test('match by the code and the semester, however Ed writes it', () => {
    for (const written of ['ABC1234', 'ABC1234 S2 2026', 'ABC1234 2026 S2'])
      expect(pairs([S1, S2], course(9, written))).toEqual([[2, 9]]);
  });

  test('match by the semester in the code where Ed’s own field disagrees', () => {
    const october = unit(3, 'ABC1234 Boats - MUM OCT 2026', 'ABC1234');
    const written = course(9, 'ABC1234 MUM OCT 2026');
    expect(pairs([S2, october], written)).toEqual([[3, 9]]);
  });

  test('match by the semester in the name where neither the code nor Ed’s own field names one', () => {
    const name = 'ABC1234 Boats - Summer B 2027 (MUM)';
    const summer = unit(3, name, 'ABC1234');
    const on = (more: Partial<EdCourse>) =>
      pairs(
        [S2, summer],
        course(9, 'ABC1234/SSB', {
          name,
          session: 'MUM',
          year: '2027',
          ...more,
        }),
      );
    expect(on({})).toEqual([[3, 9]]);
    // The other two come first, and another year is another course.
    expect(on({ session: 'Semester 2', year: '2026' })).toEqual([[2, 9]]);
    expect(on({ written: 'ABC1234 S1' })).toEqual([]);
    expect(on({ year: '2026' })).toEqual([]);
  });

  test('match by code and year where a site names no known semester and nothing else fits', () => {
    const silent = (id: number, more: Partial<EdCourse> = {}) =>
      course(id, 'ABC1234/XYZ', { session: 'MUM', ...more });
    expect(pairs([S2], silent(9))).toEqual([[2, 9]]);
    const block = unit(4, 'ABC1234 Boats - Block C 2026', 'ABC1234');
    expect(pairs([block], course(9, 'ABC1234'))).toEqual([[4, 9]]);
    // What both name is matched first, and leaves one on each site.
    expect(pairs([S1, S2], silent(9), course(8, 'ABC1234'))).toEqual([
      [2, 8],
      [1, 9],
    ]);
    // Two that fit, on either site: nobody guesses.
    expect(pairs([S1, S2], silent(9))).toEqual([]);
    expect(pairs([S2], silent(8), silent(9))).toEqual([]);
    // Another unit, another year, or no year at all.
    expect(pairs([S2], silent(9, { code: 'XYZ1000' }))).toEqual([]);
    expect(pairs([S2], silent(9, { year: '2025' }))).toEqual([]);
    expect(pairs([S2], silent(9, { year: '' }))).toEqual([]);
    const undated = unit(4, 'ABC1234 Boats', 'ABC1234');
    expect(pairs([undated], silent(9, { year: '' }))).toEqual([]);
    // One that names several fits only where one of them is the same.
    const late = (name: string) => silent(9, { name });
    expect(pairs([S2], late('Boats, S1 and S2'))).toEqual([[2, 9]]);
    expect(pairs([S2], late('Boats, S1 or winter'))).toEqual([]);
  });

  test('the same code in two semesters: each finds its own', () => {
    const first = course(8, 'ABC1234', { session: 'Semester 1' });
    expect(pairs([S1, S2], course(9, 'ABC1234'), first)).toEqual([
      [2, 9],
      [1, 8],
    ]);
    const lastYear = course(9, 'ABC1234', { year: '2025' });
    expect(pairs([S1, S2], lastYear)).toEqual([]);
  });

  test('a course for two units matches one that has either code', () => {
    const both = course(9, 'ABC1234/ABC5678', { code: 'ABC1234/ABC5678' });
    expect(pairs([S2], both)).toEqual([[2, 9]]);
  });

  test('stand alone without exactly one match', () => {
    const both = course(9, 'ABC1234/ABC5678', { code: 'ABC1234/ABC5678' });
    const other = unit(3, 'ABC5678 Sails - S2 2026', 'ABC5678');
    expect(pairs([S2, other], both)).toEqual([]);
    expect(pairs([S2], course(8, 'ABC1234'), course(9, 'ABC1234'))).toEqual([]);
    const { code: _, ...noCode } = course(9, 'ABC12**');
    expect(pairs([S2], noCode)).toEqual([]);
    expect(pairs([unit(2, 'Boats', 'ABC1234')], course(9, 'ABC1234'))).toEqual(
      [],
    );
    expect(sortedUnits([S2, other], NONE, [both]).semester).toMatchObject([
      { id: 'moodle:2', on: ['moodle'] },
      { id: 'ed:9', on: ['ed'] },
      { id: 'moodle:3', on: ['moodle'] },
    ]);
  });

  test('one that is on both is found by either key, with its course on Ed', () => {
    const ed = course(9, 'ABC1234');
    const other = course(8, 'XYZ1000', { code: 'XYZ1000' });
    const find = (key: UnitKey) => findUnit(key, [S1, S2, lounge], [ed, other]);
    for (const key of ['moodle:2', 'ed:9'] as const)
      expect(find(key)).toEqual({ unit: S2, course: ed });
    expect(find('moodle:1')).toEqual({ unit: S1 });
    expect(find('ed:8')).toEqual({ course: other });
    // A page that is no unit, and one that is not there.
    expect(find('moodle:3')).toBeUndefined();
    expect(find('ed:7')).toBeUndefined();
    expect(sortedUnits([S2], NONE, [ed, other]).semester).toMatchObject([
      { id: 'moodle:2', onEd: 9 },
      { id: 'ed:8', onEd: 8 },
    ]);
  });

  test('matched, have one group: that of the later press', () => {
    const at = (moodle: number, ed: number) =>
      joinMoves(
        byUnit([
          { id: 'moodle:2', to: 'completed', at: day(moodle) },
          { id: 'ed:9', to: 'semester', at: day(ed) },
        ]),
        [S2],
        [course(9, 'ABC1234')],
      );
    expect(at(2, 1).get('ed:9')).toMatchObject({ to: 'completed' });
    expect(at(1, 2).get('moodle:2')).toEqual({
      id: 'moodle:2',
      to: 'semester',
      at: day(2),
    });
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

test('a Moodle page without a unit code is listed beside the units, and no unit is', () => {
  const hub: SavedUnit = { id: 4, name: 'Student hub' };
  expect(otherPages([lounge, boats, hub, { ...lounge, id: 2 }])).toEqual([
    { id: 2, name: 'Lounge' },
    { id: 3, name: 'Lounge' },
    { id: 4, name: 'Student hub' },
  ]);
  expect(otherPages([boats, knots])).toEqual([]);
});
