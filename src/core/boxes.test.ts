import { describe, expect, test } from 'vitest';
import { inBoxes, onToday, unitChoices } from './boxes';
import type { DeadlineLists, Row } from './deadlines';
import { dueSoon } from './schedule';
import { pointInTime } from './time';
import type { UnitKey } from './units';

const ZONE = 'Australia/Melbourne';
const at = (melbourne: string) =>
  pointInTime(Date.parse(`${melbourne}:00+11:00`));
/** A Wednesday. */
const NOW = at('2026-10-14T09:41');

const row = (id: string, time?: string, more: Partial<Row> = {}): Row => ({
  id,
  unitKey: 'moodle:1',
  unit: 'ABC1001',
  unitName: 'Coastal Biology',
  name: id,
  dates: time ? [at(time)] : [],
  doubtful: false,
  gone: false,
  closed: false,
  ...more,
});
const lists = (more: Partial<DeadlineLists>): DeadlineLists => ({
  check: [],
  dated: [],
  noDate: [],
  done: [],
  suggested: [],
  ...more,
});
/** The rows of each box that has any, by name. */
const boxes = (given: Partial<DeadlineLists>, unit?: UnitKey) => {
  const { next, ...others } = inBoxes(lists(given), NOW, ZONE, unit);
  const filled = Object.entries(others)
    .filter(([, rows]) => rows.length > 0)
    .map(([box, rows]) => [box, rows.map(({ id }) => id)]);
  return { ...(next ? { next: next.id } : {}), ...Object.fromEntries(filled) };
};

describe('each deadline stands in one box', () => {
  test('by the weeks of the zone shown, Monday to Sunday', () => {
    const dated = [
      row('old', '2026-09-01T12:00'),
      row('last night', '2026-10-13T23:55'),
      row('this minute', '2026-10-14T09:41'),
      row('Sunday', '2026-10-18T23:55'),
      row('Monday', '2026-10-19T00:00'),
      row('next Sunday', '2026-10-25T23:59'),
      row('after', '2026-10-26T00:00'),
    ];
    expect(boxes({ dated })).toEqual({
      next: 'this minute',
      overdue: ['old', 'last night'],
      thisWeek: ['Sunday'],
      nextWeek: ['Monday', 'next Sunday'],
      later: ['after'],
    });
  });

  test('handed-in work stays in its place until its date, then it is done', () => {
    const submitted = { progress: 'submitted' } as const;
    expect(
      boxes({
        dated: [row('open', '2026-10-16T12:00')],
        done: [
          row('first', '2026-10-15T12:00', submitted),
          row('past', '2026-10-12T12:00', submitted),
          row('ticked', '2026-10-15T12:00', { progress: 'complete' }),
          row('unsure', '2026-10-15T12:00', { ...submitted, doubtful: true }),
          row('no date', undefined, submitted),
        ],
      }),
    ).toEqual({
      next: 'open',
      thisWeek: ['first'],
      done: ['past', 'ticked', 'unsure', 'no date'],
    });
  });

  test('handed-in work is never the next thing to do', () => {
    const done = [row('a', '2026-10-15T12:00', { progress: 'submitted' })];
    expect(boxes({ done })).toEqual({ thisWeek: ['a'] });
  });

  test('a doubtful date has its own box, even when it is past', () => {
    const check = [row('a', '2026-10-01T12:00', { doubtful: true })];
    expect(boxes({ check })).toEqual({ check: ['a'] });
  });

  test('work with a mark is done once its deadline has passed, not before', () => {
    const marked = { marked: true } as const;
    const dated = [
      row('a minute ago', '2026-10-14T09:40', marked),
      row('this minute', '2026-10-14T09:41', marked),
      row('no mark', '2026-10-13T12:00'),
      row('draft', '2026-10-12T12:00', { ...marked, progress: 'draft' }),
    ];
    expect(boxes({ dated })).toEqual({
      next: 'this minute',
      overdue: ['no mark'],
      done: ['a minute ago', 'draft'],
    });
  });

  test('of two dates that disagree, the later one must have passed', () => {
    const two = (id: string, second: string) => {
      const one = row(id, '2026-10-01T12:00', { doubtful: true, marked: true });
      return { ...one, dates: [...one.dates, at(second)] };
    };
    const check = [
      two('both passed', '2026-10-05T12:00'),
      two('one passed', '2026-10-20T12:00'),
      row('no date', undefined, { doubtful: true, marked: true }),
    ];
    expect(boxes({ check })).toEqual({
      check: ['one passed', 'no date'],
      done: ['both passed'],
    });
  });

  test('done by its mark, it says so and is suggested no more', () => {
    const quiz = row('a', '2026-10-01T12:00', { marked: true });
    const given = lists({ dated: [quiz], suggested: [quiz] });
    expect(inBoxes(given, NOW, ZONE)).toMatchObject({
      suggested: [],
      done: [{ id: 'a', progress: 'marked' }],
    });
    // Nothing is left to be looked at in the unit.
    expect(unitChoices(given, NOW)).toMatchObject([
      { id: 'moodle:1', open: 0 },
    ]);
  });

  test('nothing is lost or shown twice', () => {
    const given = {
      check: [row('1')],
      noDate: [row('2')],
      dated: [row('3', '2026-10-01T12:00'), row('4', '2026-12-01T12:00')],
      done: [row('5', '2026-10-15T12:00', { progress: 'submitted' }), row('6')],
    };
    const { next, ...others } = boxes(given);
    expect([next, ...Object.values(others).flat()].sort()).toEqual([
      ...'123456',
    ]);
  });
});

describe('Today: what is overdue, to check, or due in the next seven days', () => {
  const ids = (given: Partial<DeadlineLists>) => {
    const { check, overdue, coming } = onToday(lists(given), NOW);
    const names = (rows: readonly Row[]) => rows.map(({ id }) => id);
    return [names(check), names(overdue), names(coming)];
  };

  test('from this minute to exactly seven days from now, soonest first', () => {
    const dated = [
      row('long ago', '2026-09-01T12:00'),
      row('a minute ago', '2026-10-14T09:40'),
      row('this minute', '2026-10-14T09:41'),
      row('tomorrow', '2026-10-15T12:00'),
      row('in 7 days', '2026-10-21T09:41'),
      row('a minute later', '2026-10-21T09:42'),
    ];
    expect(ids({ dated })).toEqual([
      [],
      ['long ago', 'a minute ago'],
      ['this minute', 'tomorrow', 'in 7 days'],
    ]);
  });

  test('handed-in work stands in its place until its date', () => {
    const submitted = { progress: 'submitted' } as const;
    expect(
      ids({
        dated: [row('open', '2026-10-16T12:00')],
        done: [
          row('past', '2026-10-13T12:00', submitted),
          row('first', '2026-10-15T12:00', submitted),
          row('after 7 days', '2026-10-22T12:00', submitted),
          row('ticked', '2026-10-15T12:00', { progress: 'complete' }),
        ],
      }),
    ).toEqual([[], [], ['first', 'open']]);
  });

  test('a doubtful date is there whenever it may be, and one that is missing', () => {
    const check = [
      row('far', '2026-12-01T12:00', { doubtful: true }),
      row('unread', undefined, { doubtful: true }),
    ];
    expect(ids({ check })).toEqual([['far', 'unread'], [], []]);
  });

  test('past work with a mark is gone, and what has no date is not there', () => {
    const marked = row('a', '2026-10-12T12:00', { marked: true });
    expect(ids({ dated: [marked], noDate: [row('b')] })).toEqual([[], [], []]);
  });

  test('it is what Deadlines shows of these days, and no box else', () => {
    const given = lists({
      check: [row('1', '2026-10-16T12:00', { doubtful: true })],
      dated: [
        row('2', '2026-10-01T12:00'),
        row('3', '2026-10-15T12:00'),
        // Of another week, but not yet seven days away.
        { ...row('4', '2026-10-19T12:00'), unitKey: 'moodle:9', unit: 'A hub' },
        row('5', '2026-10-24T12:00'),
      ],
    });
    const today = onToday(given, NOW);
    const { next, overdue, check, thisWeek, nextWeek } = inBoxes(
      given,
      NOW,
      ZONE,
    );
    expect(today.overdue).toEqual(overdue);
    expect(today.check).toEqual(check);
    expect([...today.coming, row('5', '2026-10-24T12:00')]).toEqual([
      next,
      ...thisWeek,
      ...nextWeek,
    ]);
  });

  test('the number on the icon counts the same days', () => {
    const lastRead = { at: NOW, from: NOW, until: NOW };
    const dated = [
      row('in 7 days', '2026-10-21T09:41'),
      row('a minute later', '2026-10-21T09:42'),
    ];
    const given = lists({ dated });
    const state = {
      lists: given,
      lastRead,
      lastTry: { at: NOW, outcome: 'done' as const },
      unread: [],
    };
    expect(onToday(given, NOW).coming.length).toBe(1);
    expect(dueSoon(state, NOW)).toBe(1);
  });
});

test('the filter leaves one unit, and lists pages that are no unit last', () => {
  const given = {
    dated: [
      row('a', '2026-10-16T12:00'),
      row('b', '2026-10-15T12:00', { unitKey: 'moodle:2', unit: 'ABC1002' }),
    ],
    check: [{ ...row('c'), unitKey: 'moodle:9' as const, unit: 'A hub' }].map(
      ({ unitName: _, ...hub }) => hub,
    ),
    done: [
      row('d', '2026-10-01T12:00', { unitKey: 'moodle:2', unit: 'ABC1002' }),
    ],
  };
  expect(boxes(given, 'moodle:2')).toEqual({ next: 'b', done: ['d'] });
  expect(
    unitChoices(lists(given), NOW).map(({ unit, name, open }) => [
      unit,
      name,
      open,
    ]),
  ).toEqual([
    ['ABC1001', 'Coastal Biology', 1],
    ['ABC1002', 'Coastal Biology', 1],
    ['A hub', undefined, 1],
  ]);
});
