import { describe, expect, test } from 'vitest';
import {
  type GradeItem,
  gradesToKeep,
  partsOf,
  type SavedGrades,
  sumOf,
} from './grades';
import { pointInTime } from './time';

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
