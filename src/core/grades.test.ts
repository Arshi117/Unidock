import { describe, expect, test } from 'vitest';
import {
  type GradeItem,
  gradedOf,
  gradedToMiss,
  gradesToKeep,
  mayBeSaved,
  newGrades,
  partsOf,
  percentInName,
  readPercent,
  type SavedGraded,
  type SavedGrades,
  sumOf,
  timesToRead,
  totalOf,
  worthToSave,
} from './grades';
import { pointInTime } from './time';
import type { SortedUnit } from './units';

let ids = 0;
const item = (name: string, more: Partial<GradeItem> = {}): GradeItem => {
  ids += 1;
  return { id: ids, name, ...more };
};
const quiz = (name: string, more: Partial<GradeItem> = {}) =>
  item(name, { module: 'quiz', ...more });
const essay = (name: string, more: Partial<GradeItem> = {}) =>
  item(name, { module: 'assign', ...more });
const LABS = { id: 20, name: 'Labs' };
/** The parts in words: their name, and the names of their items. */
const parts = (...items: GradeItem[]) =>
  partsOf(items).map(({ name, items }) => [
    name && ('group' in name ? name.group : name.kind),
    items.map((one) => one.name).join(),
  ]);

describe('the parts of a unit (P-34)', () => {
  test('two assignments and ten quizzes without groups are three parts', () => {
    const quizzes = Array.from({ length: 10 }, (_, n) => quiz(`Quiz ${n + 1}`));
    const found = partsOf([essay('Plan'), ...quizzes, essay('Report')]);
    expect(found.map(({ name, items }) => [name, items.length])).toEqual([
      [undefined, 1],
      [{ kind: 'quizzes' }, 10],
      [undefined, 1],
    ]);
  });

  test('an item with one percentage in its name stands alone, and the rest of its group stays together', () => {
    expect(
      parts(
        quiz('Lab 1', { group: LABS }),
        quiz('Lab test (20%)', { group: LABS }),
        essay('Lab 2', { group: LABS }),
      ),
    ).toEqual([
      ['Labs', 'Lab 1,Lab 2'],
      [undefined, 'Lab test (20%)'],
    ]);
  });

  test.each(['Exam 40%', 'Exam (2.5 %)', 'Exam - 5%)'])(
    '“%s” has one percentage',
    (name) => {
      expect(parts(quiz(name), quiz('Quiz 1'))[0]).toEqual([undefined, name]);
    },
  );

  test.each(['20% of 50%', 'Exam 40', 'Exam 100 points', '% of class'])(
    '“%s” has not',
    (name) => {
      expect(parts(quiz(name), quiz('Quiz 1'))).toEqual([
        ['quizzes', `${name},Quiz 1`],
      ]);
    },
  );

  test('what is no assignment forms at most three parts, each where its first item stands', () => {
    expect(
      parts(
        item('Knots', { module: 'scorm' }),
        item('Attendance', { module: 'attendance' }),
        quiz('Quiz 1'),
        item('Class test'),
        quiz('Quiz 2'),
      ),
    ).toEqual([
      ['other', 'Knots,Class test'],
      ['attendance', 'Attendance'],
      ['quizzes', 'Quiz 1,Quiz 2'],
    ]);
  });

  test('a part keeps its sign when its first item leaves or is renamed', () => {
    const [one, two] = [quiz('Quiz 1'), quiz('Quiz 2')];
    const before = partsOf([one, two]).map(({ id }) => id);
    expect(partsOf([two]).map(({ id }) => id)).toEqual(before);
    const plan = essay('Plan');
    expect(partsOf([{ ...plan, name: 'The plan' }])[0]?.id).toBe(
      partsOf([plan])[0]?.id,
    );
  });
});

describe('the sum of a part (P-23)', () => {
  test('it is over what is marked, 0 included', () => {
    expect(
      sumOf([
        quiz('1', { mark: '8.00', points: 8, max: 10 }),
        quiz('2', { mark: '0.00', points: 0, max: 20 }),
        quiz('3', { max: 10 }),
      ]),
    ).toEqual({ marked: 2, points: 8, max: 30 });
  });

  test('a mark in letters or without a highest mark is marked, but in no sum', () => {
    const letters = quiz('1', { mark: 'Satisfactory', max: 3 });
    const open = quiz('2', { mark: '8.00', points: 8 });
    const ofNone = quiz('3', { mark: '0.00', points: 0, max: 0 });
    expect(sumOf([letters, open, ofNone])).toEqual({ marked: 3 });
    expect(
      sumOf([letters, quiz('4', { mark: '1.00', points: 1, max: 2 })]),
    ).toEqual({ marked: 2, points: 1, max: 2 });
  });

  test('nothing marked has no sum, not 0', () => {
    expect(sumOf([quiz('1', { max: 10 })])).toEqual({ marked: 0 });
  });
});

describe('what a sync keeps (P-21)', () => {
  const HOUR = 60 * 60 * 1000;
  const at = (hours: number) => pointInTime(hours * HOUR);
  const items = [quiz('Quiz 1', { mark: '8.00', points: 8, max: 10 })];
  const saved: SavedGrades = { id: 'moodle:1', readAt: at(1), items };
  const keep = (
    found: Parameters<typeof gradesToKeep>[1],
    before: SavedGrades | undefined,
    hours: number,
  ) => gradesToKeep('moodle:1', found, before, at(hours));

  test('a page that was not read leaves the marks and their time', () => {
    expect(keep(undefined, saved, 2)).toEqual({ ...saved, unread: true });
    expect(keep(items, { ...saved, unread: true }, 3)).toEqual({
      ...saved,
      readAt: at(3),
    });
  });

  test('a page that was never read says so, and not that there are no grades', () => {
    expect(keep(undefined, undefined, 2)).toEqual({
      id: 'moodle:1',
      items: [],
      unread: true,
    });
  });

  test('a mark that the teacher takes back is gone', () => {
    const { mark: _, points: __, ...without } = items[0] as GradeItem;
    expect(keep([without], saved, 2).items).toEqual([without]);
  });

  test('a page that is suddenly empty is believed after a day', () => {
    const doubted = keep([], saved, 2);
    expect(doubted).toEqual({ ...saved, unread: true, emptySince: at(2) });
    expect(keep([], doubted, 25)).toEqual(doubted);
    expect(keep([], doubted, 26)).toEqual({
      id: 'moodle:1',
      readAt: at(26),
      items: [],
    });
  });

  test('a unit without a grade page is told apart, and one that is gone keeps its marks', () => {
    expect(keep('noPage', undefined, 2)).toEqual({
      id: 'moodle:1',
      readAt: at(2),
      items: [],
      noPage: true,
    });
    expect(keep('noPage', saved, 99)).toEqual({ ...saved, unread: true });
  });
});

/** Saves the percentages in the order of the parts, and works out the total. */
const saved = (items: GradeItem[], ...percents: number[]) =>
  worthToSave(
    'moodle:1',
    items,
    partsOf(items).flatMap(({ id }, i) => {
      const percent = percents[i];
      return percent === undefined ? [] : { part: id, percent };
    }),
  );
const total = (items: GradeItem[], ...percents: number[]) => {
  const worth = saved(items, ...percents);
  return totalOf(partsOf(items, worth), worth);
};
const marked = (points: number, max: number, more: Partial<GradeItem> = {}) =>
  essay('Essay', { mark: points.toFixed(2), points, max, ...more });

describe('the course total so far (P-23)', () => {
  test('a quiz worth 10%, scored 6 of 10, brings 6 of 100, and 10% is marked', () => {
    const items = [
      quiz('Quiz', { mark: '6.00', points: 6, max: 10 }),
      essay('Essay', { max: 50 }),
    ];
    expect(total(items, 10, 90)).toMatchObject({
      points: 6,
      marked: 10,
      sum: 100,
      isPartly: false,
      leftOut: 0,
    });
  });

  test('in a part marked in part, each item counts by its highest mark', () => {
    const items = [
      quiz('1', { mark: '10.00', points: 10, max: 10 }),
      quiz('2', { mark: '15.00', points: 15, max: 30 }),
      quiz('3', { max: 40 }),
    ];
    const found = total(items, 40);
    expect(found).toMatchObject({ points: 12.5, marked: 20 });
    expect(items.map(({ id }) => found.items.get(id))).toEqual([
      { worth: 5, brings: 5 },
      { worth: 15, brings: 7.5 },
      { worth: 20 },
    ]);
    expect(found.parts.get('quizzes')).toEqual({ worth: 40, brings: 12.5 });
  });

  test('0 is a mark that brings nothing, and no mark is none', () => {
    expect(total([marked(0, 10)], 30)).toMatchObject({ points: 0, marked: 30 });
    const open = total([essay('Essay', { max: 10 })], 30);
    expect(open).toMatchObject({ points: 0, marked: 0, leftOut: 0 });
    expect([...open.parts.values()]).toEqual([{ worth: 30 }]);
  });

  test('letters and marks without a highest one are left out, counted, and never make others count more', () => {
    const word = quiz('1', { mark: 'Satisfactory', max: 10 });
    const items = [
      word,
      quiz('2', { mark: '5.00', points: 5, max: 10 }),
      quiz('3', { mark: '7.00', points: 7 }),
    ];
    const found = total(items, 20);
    expect(found).toMatchObject({ points: 5, marked: 10, leftOut: 2 });
    expect(total(items, 0).leftOut).toBe(0);
  });

  test('a part without a percentage means that there is no total', () => {
    const items = [marked(5, 10), marked(5, 10)];
    expect(total(items, 50)).toMatchObject({ isPartly: true, sum: 50 });
    expect(total(items, 50, 0).isPartly).toBe(false);
    // Nothing is made up for the part that was not given.
    expect(saved(items, 50).parts).toMatchObject([{ percent: 50 }]);
  });

  test('percentages of 15, 25 and 0 add up to 40', () => {
    expect(
      total([marked(1, 1), marked(1, 1), marked(1, 1)], 15, 25, 0),
    ).toMatchObject({ sum: 40, points: 40, marked: 40 });
  });
});

describe('percentages in names (P-35)', () => {
  const says = (name: string, more: Partial<GradeItem> = {}) =>
    partsOf([quiz(name, more)]).map(percentInName)[0];

  test.each([
    ['Essay (20%)', 20],
    ['Quiz (2.5%)', 2.5],
    ['Lab - 5%)', 5],
    ['Exam 100 %', 100],
  ])('“%s” fills in %s', (name, percent) => {
    expect(says(name)).toBe(percent);
  });

  test.each(['20% of 50%', 'Quiz 0%', 'Bonus 120%', 'Quiz 1', 'Lab 1,5%'])(
    '“%s” fills in nothing',
    (name) => {
      expect(says(name)).toBeUndefined();
    },
  );

  test('an assignment with two percentages fills in nothing either', () => {
    const [part] = partsOf([essay('Essay 20% of 50%')]);
    expect(part && percentInName(part)).toBeUndefined();
  });

  test('the name of a group is not read', () => {
    const labs = partsOf([quiz('1', { group: { id: 20, name: 'Labs 30%' } })]);
    expect(labs.map(percentInName)).toEqual([undefined]);
  });
});

describe('what the student types and saves (A-20)', () => {
  test.each([
    ['', 0],
    ['  ', 0],
    ['0', 0],
    ['12.5', 12.5],
    ['12,5', 12.5],
    ['20%', 20],
    ['100', 100],
  ])('“%s” is %s', (typed, percent) => {
    expect(readPercent(typed)).toBe(percent);
  });

  test.each(['-5', '101', 'ten', '1e1', '5 5', '.', '1.2.3', 'NaN'])(
    '“%s” is no percentage',
    (typed) => {
      expect(readPercent(typed)).toBeUndefined();
    },
  );

  test('together they are 100 at most, whatever adding does to them', () => {
    expect(mayBeSaved([33.3, 33.3, 33.4])).toBe(true);
    expect(mayBeSaved(Array.from({ length: 10 }, () => 0.1 + 9.9))).toBe(true);
    expect(mayBeSaved([60, 41])).toBe(false);
    expect(mayBeSaved([-5, 50])).toBe(false);
    expect(mayBeSaved([Number.NaN])).toBe(false);
  });

  const exam = quiz('Exam (40%)');
  const first = quiz('Quiz 1');
  const second = quiz('Quiz 2');
  const sorted = (
    items: GradeItem[],
    worth = saved([exam, first, second], 40, 60),
  ) =>
    partsOf(items, worth).map(({ id, items }) => [
      id,
      items.map(({ name }) => name).join(),
    ]);

  test('once saved, a changed name moves nothing and changes no percentage', () => {
    const worth = saved([exam, first, second], 40, 60);
    const renamed = [
      { ...exam, name: 'Exam' },
      { ...first, name: 'Quiz 1 (10%)' },
      second,
    ];
    expect(sorted(renamed, worth)).toEqual([
      [`item:${exam.id}`, 'Exam'],
      ['quizzes', 'Quiz 1 (10%),Quiz 2'],
    ]);
    const found = totalOf(partsOf(renamed, worth), worth);
    expect([...found.parts.values()]).toEqual([{ worth: 40 }, { worth: 60 }]);
  });

  test('a new item joins its part, or is a new one that the total waits for', () => {
    const worth = saved([exam, first, second], 40, 60);
    const more = [exam, first, second, quiz('Quiz 3')];
    expect(sorted(more, worth)).toEqual([
      [`item:${exam.id}`, 'Exam (40%)'],
      ['quizzes', 'Quiz 1,Quiz 2,Quiz 3'],
    ]);
    expect(totalOf(partsOf(more, worth), worth).isPartly).toBe(false);
    const other = [...more, essay('Report')];
    expect(totalOf(partsOf(other, worth), worth).isPartly).toBe(true);
  });

  test('a part that is gone no longer adds to the sum', () => {
    const worth = saved([exam, first, second], 40, 60);
    expect(totalOf(partsOf([first, second], worth), worth)).toMatchObject({
      sum: 60,
      isPartly: false,
    });
  });

  test('saved again, the parts are made from the names as they are then', () => {
    const renamed = { ...first, name: 'Quiz 1 (10%)' };
    const worth = saved([exam, renamed, second], 40, 10, 50);
    expect(sorted([exam, renamed, second], worth)).toEqual([
      [`item:${exam.id}`, 'Exam (40%)'],
      [`item:${first.id}`, 'Quiz 1 (10%)'],
      ['quizzes', 'Quiz 2'],
    ]);
  });
});

describe('new grades (P-13)', () => {
  const HOUR = 60 * 60 * 1000;
  const now = pointInTime(Date.UTC(2026, 10, 15));
  const ago = (hours: number) => pointInTime(now - hours * HOUR);
  const unit: SortedUnit = {
    id: 'moodle:1',
    code: 'ABC1001',
    name: 'Made up',
    on: ['moodle'],
  };
  const work = essay('Essay', { cmid: 5, mark: '7.00', points: 7, max: 10 });
  const known = (more: Partial<SavedGraded> = {}) =>
    new Map<string, SavedGraded>([
      ['moodle:5', { id: 'moodle:5', mark: '7.00', ...more }],
    ]);

  test('a mark is new for 24 hours from when it was given, the newest first', () => {
    const given = [25, 23, 2, 24].map((hours) => ({
      unit,
      item: work,
      at: ago(hours),
    }));
    expect(newGrades(given, now).map(({ at }) => at)).toEqual([
      ago(2),
      ago(23),
    ]);
  });

  test('one without a time, or whose time belongs to another mark, is not new', () => {
    expect(gradedOf(unit, [work], known({ at: ago(2) }))).toEqual([
      { unit, item: work, at: ago(2) },
    ]);
    for (const other of [
      known(),
      known({ at: ago(2), mark: '6.00' }),
      new Map<string, SavedGraded>(),
    ])
      expect(gradedOf(unit, [work], other)).toEqual([]);
  });

  test('each mark of an assignment is asked for once, and a changed one again', () => {
    const asked = (item: GradeItem, saved = known()) =>
      timesToRead([item], saved, now);
    expect(asked(work, new Map())).toEqual(['moodle:5']);
    expect(asked(work)).toEqual([]);
    expect(asked(work, known({ at: ago(2) }))).toEqual([]);
    expect(asked({ ...work, mark: '8.00' })).toEqual(['moodle:5']);
  });

  test('a quiz, an assignment without a mark and a line without a page are not asked for', () => {
    const { mark: _, ...open } = work;
    const { cmid: __, ...nowhere } = work;
    const other = quiz('Quiz', { cmid: 6, mark: '7.00' });
    expect(timesToRead([open, nowhere, other], new Map(), now)).toEqual([]);
  });

  test('a page that could not be read is tried again for a day', () => {
    const miss = (mark: string, saved?: SavedGraded, at = now) =>
      gradedToMiss('moodle:5', mark, saved, at);
    const first = miss('7.00', undefined, ago(23));
    expect(first).toEqual({
      id: 'moodle:5',
      mark: '7.00',
      missedSince: ago(23),
    });
    expect(timesToRead([work], known(first), now)).toEqual(['moodle:5']);
    // It counts from the first time, and anew for another mark.
    expect(miss('7.00', first).missedSince).toBe(ago(23));
    expect(miss('8.00', first).missedSince).toBe(now);
    const old = known(miss('7.00', undefined, ago(24)));
    expect(timesToRead([work], old, now)).toEqual([]);
  });
});
