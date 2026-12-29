import { describe, expect, test } from 'vitest';
import {
  deadlineLists,
  type ListSays,
  mayTick,
  type SavedDate,
  type SavedItem,
  type SavedUnit,
  suddenlyEmpty,
  type Tick,
} from './deadlines';
import {
  clocksDiffer,
  fromUnixSeconds,
  monthsAround,
  type PointInTime,
  pointInTime,
  sameOnTheClock,
} from './time';

const day = (n: number) => pointInTime(Date.UTC(2026, 10, n));
const NOW = day(15);
const last = { at: NOW, from: day(1), until: day(30) };
const boats: SavedUnit = {
  id: 1,
  name: 'Boats',
  code: 'ABC1234',
  lists: { at: NOW, complete: true },
};
const partly: SavedUnit = { ...boats, lists: { at: NOW, complete: false } };
const lounge: SavedUnit = { id: 2, name: 'Lounge' };

const essay = (more: Partial<SavedItem> = {}): SavedItem => ({
  id: 'a',
  unitId: 1,
  name: 'Essay',
  module: 'assign',
  list: 'dated',
  seenAt: NOW,
  ...more,
});
const survey: SavedItem = {
  id: 'b',
  unitId: 2,
  name: 'Survey',
  module: 'scorm',
  seenAt: NOW,
};
/** Numbered by its day, so that a test reads as the days it is about. */
const found = (
  at: number,
  kind: SavedDate['kind'] = 'due',
  more: Partial<SavedDate> = {},
): SavedDate => ({
  id: `calendar:${kind}${at}`,
  itemId: 'a',
  source: 'calendar',
  kind,
  at: day(at),
  seenAt: NOW,
  ...more,
});
const listed = (at: number, more: Partial<SavedDate> = {}) =>
  found(at, 'due', { id: 'list:a', source: 'list', ...more });
const OLD = { seenAt: day(14) };

/** Which list each row is in, with its days and marks. */
function lists(
  items: SavedItem[],
  dates: SavedDate[],
  units = [boats, lounge],
  timeZone = 'UTC',
) {
  const all = deadlineLists({ units, items, dates, last, timeZone });
  return Object.fromEntries(
    Object.entries(all)
      .filter(([, rows]) => rows.length > 0)
      .map(([name, rows]) => [
        name,
        rows.map((row) =>
          [
            row.name,
            ...row.dates.map((at) => (at - day(0)) / 86_400_000),
            ...(row.gone ? ['gone'] : []),
          ].join(' '),
        ),
      ]),
  );
}

describe('an assignment or quiz', () => {
  test.each<[string, SavedDate[], object]>([
    ['both sources agree', [listed(6), found(6)], { dated: ['Essay 6'] }],
    [
      'the calendar is silent, because it can be filtered',
      [listed(6)],
      { dated: ['Essay 6'] },
    ],
    [
      'they disagree: both are shown, the earlier first',
      [listed(9), found(6)],
      { check: ['Essay 6 9'] },
    ],
    [
      'the student’s own date is earlier than the general one',
      [listed(6), found(9), found(6, 'own')],
      { dated: ['Essay 6'] },
    ],
    [
      'the student’s own date is later than the general one',
      [listed(9), found(6), found(9, 'own')],
      { dated: ['Essay 9'] },
    ],
    [
      'a date for the student’s group beside the general one',
      [listed(6), found(9), found(6, 'due', { id: 'calendar:group' })],
      { dated: ['Essay 6'] },
    ],
    [
      'the list shows the general date and the calendar an own one',
      [listed(9), found(9), found(6, 'own')],
      { check: ['Essay 6 9'] },
    ],
    [
      'more time was given, which the list does not show',
      [listed(6), found(6), found(12, 'extension')],
      { dated: ['Essay 12'] },
    ],
    [
      'an old calendar date from before it was moved',
      [listed(9), found(9), found(6, 'due', OLD)],
      { dated: ['Essay 9'] },
    ],
  ])('%s', (_, dates, expected) => {
    expect(lists([essay()], dates)).toEqual(expected);
  });

  const says = (
    list: ListSays | undefined,
    dates: SavedDate[],
    units?: SavedUnit[],
    more: Partial<SavedItem> = {},
  ) => {
    const { list: _, ...item } = essay(more);
    return lists([list ? { ...item, list } : item], dates, units);
  };

  test('without a date it is listed as such', () => {
    expect(says('noDate', [])).toEqual({ noDate: ['Essay'] });
    expect(says('noDate', [found(6, 'due', OLD)])).toEqual({
      noDate: ['Essay'],
    });
  });

  test('no date in the list but one in the calendar is a disagreement', () => {
    expect(says('noDate', [found(6)])).toEqual({ check: ['Essay 6'] });
  });

  test('an unreadable date stands on top, with what is known', () => {
    expect(says('unreadable', [])).toEqual({ check: ['Essay'] });
    expect(says('unreadable', [found(6)])).toEqual({ check: ['Essay 6'] });
    expect(says('unreadable', [found(6), listed(9, OLD)])).toEqual({
      check: ['Essay 6 9'],
    });
    expect(says('unreadable', [found(6, 'due', OLD)])).toEqual({
      check: ['Essay 6'],
    });
  });

  test('in a unit that was read in part, silence is not trusted', () => {
    expect(says('dated', [listed(6, OLD)], [partly], OLD)).toEqual({
      check: ['Essay 6'],
    });
    expect(says(undefined, [found(6)], [partly])).toEqual({
      check: ['Essay 6'],
    });
  });

  test('only in the calendar, it still has its date', () => {
    expect(says(undefined, [found(6)])).toEqual({ dated: ['Essay 6'] });
    expect(says('closed', [found(6)])).toEqual({ dated: ['Essay 6'] });
    expect(says('closed', [])).toEqual({ noDate: ['Essay'] });
  });

  test('nowhere any more, it stays and says so', () => {
    const dates = [listed(6, OLD), found(6, 'due', OLD)];
    expect(says('dated', dates, undefined, OLD)).toEqual({
      dated: ['Essay 6 gone'],
    });
    // Without a date there is nothing to miss.
    expect(says('noDate', [], undefined, OLD)).toEqual({});
  });

  test('handed in, it is under done, latest first, also with a doubtful date', () => {
    const report = essay({ id: 'c', name: 'Report', progress: 'submitted' });
    const quiz = essay({ id: 'd', name: 'Quiz', progress: 'attempted' });
    const draft = essay({ id: 'e', name: 'Draft', progress: 'draft' });
    expect(
      lists(
        [report, quiz, draft],
        [
          listed(3, { itemId: 'c', id: '1' }),
          listed(8, { itemId: 'd', id: '2' }),
          found(7, 'due', { itemId: 'd', id: '3' }),
          listed(9, { itemId: 'e', id: '4' }),
        ],
      ),
    ).toEqual({ dated: ['Draft 9'], done: ['Quiz 7 8', 'Report 3'] });
  });

  test('two dates that look alike on a page are no disagreement', () => {
    const at = pointInTime(day(6) + 59_000);
    expect(lists([essay()], [listed(6), found(6, 'due', { at })])).toEqual({
      dated: ['Essay 6'],
    });
    // Melbourne, 5 April 2026: 2:30 am comes twice.
    const first = pointInTime(Date.parse('2026-04-04T15:30:00Z'));
    const second = pointInTime(Date.parse('2026-04-04T16:30:00Z'));
    const dates = [listed(1, { at: first }), found(1, 'due', { at: second })];
    const names = (zone: string) =>
      Object.keys(lists([essay()], dates, undefined, zone));
    expect(names('Australia/Melbourne')).toEqual(['dated']);
    expect(names('UTC')).toEqual(['check']);
  });
});

describe('a suggested completion date', () => {
  test('stands apart and is never the deadline', () => {
    const dates = [listed(9), found(9), found(4, 'suggested')];
    expect(lists([essay()], dates)).toEqual({
      dated: ['Essay 9'],
      suggested: ['Essay 9'],
    });
    const { suggested } = deadlineLists({
      units: [boats],
      items: [essay()],
      dates,
      last,
      timeZone: 'UTC',
    });
    expect(suggested[0]?.suggested).toBe(day(4));
  });

  test('is over once it is followed, or no longer in the calendar', () => {
    const one = found(4, 'suggested');
    expect(lists([essay({ progress: 'complete' })], [listed(9), one])).toEqual({
      done: ['Essay 9'],
    });
    expect(lists([essay()], [listed(9), { ...one, ...OLD }])).toEqual({
      dated: ['Essay 9'],
    });
  });

  test('is listed for an activity that has no deadline at all', () => {
    const page = { ...survey, module: 'page' };
    expect(lists([page], [found(4, 'suggested', { itemId: 'b' })])).toEqual({
      suggested: ['Survey'],
    });
  });
});

describe('other kinds, which only the calendar knows', () => {
  const b = (at: number, more: Partial<SavedDate> = {}) =>
    found(at, 'due', { itemId: 'b', ...more });

  test('rows stand soonest first, under the unit code or else the page’s name', () => {
    const { dated } = deadlineLists({
      units: [boats, lounge],
      items: [essay(), survey],
      dates: [b(9), listed(5)],
      last,
      timeZone: 'UTC',
    });
    expect(dated.map((row) => row.unit)).toEqual(['ABC1234', 'Lounge']);
  });

  test('one that left the calendar stays and says so', () => {
    expect(lists([survey], [b(5, OLD)])).toEqual({ dated: ['Survey 5 gone'] });
  });

  test('one that was moved shows only its new date', () => {
    expect(lists([survey], [b(5, OLD), b(20)])).toEqual({
      dated: ['Survey 20'],
    });
  });

  test('two dates that are both listed are two deadlines', () => {
    const all = deadlineLists({
      units: [lounge],
      items: [survey],
      dates: [b(5), b(8)],
      last,
      timeZone: 'UTC',
    });
    expect(all.dated.map((row) => row.dates)).toEqual([[day(5)], [day(8)]]);
    expect(new Set(all.dated.map((row) => row.id)).size).toBe(2);
  });

  test('a date outside the months that were read is not called gone', () => {
    const at = pointInTime(Date.UTC(2026, 0, 1));
    expect(lists([survey], [b(1, { ...OLD, at })]).dated?.[0]).not.toContain(
      'gone',
    );
  });

  test('a date whose item is unknown is still listed', () => {
    expect(lists([], [b(5)])).toEqual({ dated: [' 5'] });
  });
});

test('clocks are compared, not the names of zones', () => {
  const winter = pointInTime(Date.UTC(2026, 6, 1));
  expect(clocksDiffer('Asia/Kuala_Lumpur', 'Asia/Singapore', winter)).toBe(
    false,
  );
  expect(clocksDiffer('Asia/Kuala_Lumpur', 'Australia/Perth', winter)).toBe(
    false,
  );
  // The same in winter, an hour apart in summer.
  expect(
    clocksDiffer('Australia/Brisbane', 'Australia/Melbourne', winter),
  ).toBe(true);
});

test('two times in the same minute look the same', () => {
  const at = (iso: string) => pointInTime(Date.parse(iso));
  const same = (a: string, b: string) => sameOnTheClock(at(a), at(b), 'UTC');
  expect(same('2026-11-06T12:55:00Z', '2026-11-06T12:55:59Z')).toBe(true);
  expect(same('2026-11-06T12:55:59Z', '2026-11-06T12:56:00Z')).toBe(false);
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

test.each([
  ['Boats', 'ABC1234', 'Boats'],
  ['ABC1234 - Boats & Tides - S2 2026', 'ABC1234', 'Boats & Tides - S2 2026'],
  ['ABC1234/XYZ1234: Knots', 'ABC1234/XYZ1234', 'Knots'],
  ['Boats after ABC1234', 'ABC1234', 'Boats after ABC1234'],
])('the name "%s" beside its code %s is "%s"', (name, code, shown) => {
  const units = [{ ...boats, name, code }];
  const saved = { units, items: [essay()], dates: [listed(20)], last };
  const { dated } = deadlineLists({ ...saved, timeZone: 'UTC' });
  expect(dated.map((row) => row.unitName)).toEqual([shown]);
});

describe('what the student marks done', () => {
  const at = (n: number) => pointInTime(last.at + n);
  const group: SavedItem = {
    id: 'moodle:77',
    unitId: boats.id,
    name: 'Group',
    module: 'choicegroup',
    tracked: false,
    seenAt: last.at,
  };
  const date = (id: string, seenAt: PointInTime): SavedDate => ({
    id,
    itemId: group.id,
    source: 'calendar',
    kind: 'due',
    at: at(id === 'a' ? 1000 : 2000),
    seenAt,
  });
  const rows = (
    item: Partial<SavedItem>,
    dates: SavedDate[],
    ticks: Tick[] = [],
  ) => {
    const { suggested: _, ...all } = deadlineLists({
      units: [boats],
      items: [{ ...group, ...item }],
      dates,
      last,
      timeZone: 'UTC',
      ticks,
    });
    return Object.entries(all).flatMap(([list, found]) =>
      found.map((row) => [list, row.progress, row.canTick]),
    );
  };
  const ticked = [{ id: group.id, at: at(-10) }];
  const OPEN = ['dated', undefined, 'always'];
  const DONE = ['done', 'ticked', undefined];

  test('one press is for all dates of the item', () => {
    const two = [date('a', last.at), date('b', last.at)];
    expect(rows({}, two)).toEqual([OPEN, OPEN]);
    expect(rows({}, two, ticked)).toEqual([DONE, DONE]);
  });

  test('stays done while Moodle keeps no completion for it, however often it is seen', () => {
    expect(rows({}, [date('a', at(0))], ticked)).toEqual([DONE]);
  });

  test('what had left Moodle is open again when it comes back', () => {
    const work = { module: 'scorm', tracked: true };
    const gone = [date('a', at(-20))];
    expect(rows(work, gone)).toEqual([OPEN]);
    expect(rows(work, gone, ticked)).toEqual([DONE]);
    expect(rows(work, [date('a', last.at)], ticked)).toEqual([
      ['dated', undefined, undefined],
    ]);
  });

  test('stays done when its date is older than what the calendar was asked for', () => {
    const old = { ...date('a', at(-20)), at: pointInTime(last.from - 1) };
    expect(rows({ module: 'assign' }, [old], ticked)).toEqual([DONE]);
    expect(rows({ tracked: true }, [old], ticked)).toEqual([DONE]);
  });

  describe.each(['quiz', 'assign'])('an untracked %s', (module) => {
    const work = { module, list: 'dated' } as const;
    const due = (n: number): SavedDate => ({
      ...date('a', last.at),
      source: 'list',
      at: at(n),
    });
    const only = (item: Partial<SavedItem>, found: SavedDate[]) => {
      const { dated, check, noDate } = deadlineLists({
        units: [boats],
        items: [{ ...group, ...work, ...item }],
        dates: found,
        last,
        timeZone: 'UTC',
      });
      const [row] = [...dated, ...check, ...noDate];
      if (!row) throw new Error('it is in no list');
      return row;
    };
    const MINUTE = 60_000;

    test('can be marked a minute after its deadline, not a minute before', () => {
      const row = only({}, [due(0)]);
      expect(mayTick(row, at(-MINUTE))).toBe(false);
      expect(mayTick(row, at(MINUTE))).toBe(true);
    });

    test('of two dates that disagree, the later one must have passed', () => {
      const two = [due(0), date('b', last.at)].map((one, n) => ({
        ...one,
        at: at(n * 60 * MINUTE),
      }));
      const row = only({}, two);
      expect(row.dates).toHaveLength(2);
      expect(mayTick(row, at(30 * MINUTE))).toBe(false);
      expect(mayTick(row, at(61 * MINUTE))).toBe(true);
    });

    test('cannot without a date, or when Moodle tracks it or may do so', () => {
      const late = at(MINUTE);
      expect(mayTick(only({ list: 'noDate' }, []), late)).toBe(false);
      expect(mayTick(only({ tracked: true }, [due(0)]), late)).toBe(false);
      const { tracked: _known, ...unknown } = group;
      const { dated } = deadlineLists({
        units: [boats],
        items: [{ ...unknown, ...work }],
        dates: [due(0)],
        last,
        timeZone: 'UTC',
      });
      expect(dated.map((row) => mayTick(row, late))).toEqual([false]);
    });

    test('stays done, and is open again when its deadline is moved to later', () => {
      const pressed = [{ id: group.id, at: at(-10) }];
      expect(rows(work, [due(-20)], pressed)).toEqual([DONE]);
      expect(rows(work, [due(20)], pressed)).toEqual([
        ['dated', undefined, 'afterDeadline'],
      ]);
    });
  });

  test('what Moodle says is done keeps Moodle’s word', () => {
    expect(
      rows({ progress: 'complete' }, [date('a', last.at)], ticked),
    ).toEqual([['done', 'complete', undefined]]);
  });
});
