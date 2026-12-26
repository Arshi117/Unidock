import { expect, test } from 'vitest';
import { deadlineRows, type SavedDate, suddenlyEmpty } from './deadlines';
import { fromUnixSeconds, monthsAround, pointInTime } from './time';

const day = (n: number) => pointInTime(Date.UTC(2026, 10, n));
const last = { at: day(15), from: day(1), until: day(30) };
const units = [
  { id: 1, name: 'Boats', code: 'ABC1234' },
  { id: 2, name: 'Lounge' },
];
const items = [
  { id: 'a', unitId: 1, name: 'Essay' },
  { id: 'b', unitId: 2, name: 'Survey' },
];
const date = (
  id: string,
  itemId: string,
  at: number,
  seen = 15,
): SavedDate => ({
  id,
  itemId,
  source: 'calendar',
  at: day(at),
  seenAt: day(seen),
});
const rows = (dates: SavedDate[]) =>
  deadlineRows(units, items, dates, last).map((r) => [r.id, r.gone]);

test('rows stand soonest first, under the unit code or else the page’s name', () => {
  expect(
    deadlineRows(units, items, [date('2', 'b', 9), date('1', 'a', 5)], last),
  ).toEqual([
    { id: '1', unit: 'ABC1234', name: 'Essay', at: day(5), gone: false },
    { id: '2', unit: 'Lounge', name: 'Survey', at: day(9), gone: false },
  ]);
});

test('a deadline that left the calendar stays and says so', () => {
  expect(rows([date('1', 'a', 5, 14)])).toEqual([['1', true]]);
});

test('a deadline that was moved shows only its new date', () => {
  expect(rows([date('1', 'a', 5, 14), date('2', 'a', 20)])).toEqual([
    ['2', false],
  ]);
});

test('two dates that are both listed are both shown', () => {
  expect(rows([date('1', 'a', 5), date('2', 'a', 8)])).toEqual([
    ['1', false],
    ['2', false],
  ]);
});

test('a date outside the months that were read is not called gone', () => {
  const old = {
    ...date('1', 'a', 1, 14),
    at: pointInTime(Date.UTC(2026, 0, 1)),
  };
  expect(rows([old])).toEqual([['1', false]]);
});

test('a date whose item is unknown is still listed', () => {
  expect(rows([date('1', 'nowhere', 5)])).toEqual([['1', false]]);
});

test('a full list that is suddenly empty is suspicious; an empty one is not', () => {
  expect(suddenlyEmpty(3, 0)).toBe(true);
  expect(suddenlyEmpty(0, 0)).toBe(false);
  expect(suddenlyEmpty(3, 1)).toBe(false);
});

test('months go over the turn of the year', () => {
  expect(monthsAround({ year: 2026, month: 12 }, 1, 2)).toEqual([
    { year: 2026, month: 11 },
    { year: 2026, month: 12 },
    { year: 2027, month: 1 },
    { year: 2027, month: 2 },
  ]);
  expect(monthsAround({ year: 2026, month: 1 }, 1, 0)[0]).toEqual({
    year: 2025,
    month: 12,
  });
});

test('Moodle’s 0 means no date', () => {
  expect(fromUnixSeconds(0)).toBeUndefined();
  expect(fromUnixSeconds(Number.NaN)).toBeUndefined();
  expect(fromUnixSeconds(10)).toBe(10_000);
});
