import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { createEd } from '../connectors/ed';
import {
  lessonAnswer,
  lessonsAnswer,
  type MadeUpEd,
  type MadeUpLesson,
  madeUpEdGate,
  SIGNED_OUT,
  SOLUTION,
  TOKEN,
  TOO_MANY,
} from '../connectors/ed.fixture';
import type { Answer, EdRequest } from '../connectors/gate';
import { createMoodle } from '../connectors/moodle';
import { COURSES, madeUpGate } from '../connectors/moodle.fixture';
import { lessonsNotRead } from '../core/material';
import { pointInTime } from '../core/time';
import { type Database, openDatabase } from '../store/database';
import { moveAnyUnit, readEdSyncState } from '../store/ed';
import { readEdShelf, readUnit } from '../store/material';
import { readOverview } from '../store/moodle';
import { markDone } from '../store/ticks';
import { readLesson, syncEd, syncEdUnit } from './run';

const NONE: Answer = { kind: 'none' };
const REFUSED: Answer = { kind: 'text', status: 403, text: '{}' };
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

let database: Database;
let clock: number;
let token: string | undefined;
let online: boolean;
beforeEach(async () => {
  await Dexie.delete('unidock');
  database = await openDatabase();
  clock = Date.UTC(2026, 10, 15);
  token = TOKEN;
  online = true;
});
afterEach(() => database.close());

/** Parts with a made-up Ed. `during` runs after each of its answers. */
function parts(made: MadeUpEd, during?: (request: EdRequest) => unknown) {
  const { gate, requests } = madeUpEdGate(made);
  return {
    requests,
    parts: {
      moodle: createMoodle(
        madeUpGate({
          userId: 7,
          courses: Object.values(COURSES),
          events: [],
        }).gate,
      ),
      database,
      now: () => new Date(clock),
      online: () => online,
      openBehind: async () => undefined,
      pause: async () => {},
      ed: createEd(async (request) => {
        const answer = await gate(request);
        await during?.(request);
        return answer;
      }),
      signIn: {
        read: async () => token,
        forget: async () => {
          token = undefined;
        },
      },
    },
  };
}
const askedFor = (requests: readonly EdRequest[]) =>
  requests.flatMap((one): (string | number)[] =>
    one.ed === 'lessons'
      ? [`list ${one.courseId}`]
      : one.ed === 'lesson'
        ? [one.lessonId]
        : one.ed === 'questions' || one.ed === 'answers'
          ? [`${one.ed} ${one.slideId}`]
          : one.ed === 'submissions' || one.ed === 'task'
            ? [`${one.ed} ${one.taskId}`]
            : [],
  );
async function read(made: MadeUpEd, during?: (request: EdRequest) => unknown) {
  clock += MINUTE;
  const { requests, parts: all } = parts(made, during);
  const outcome = await syncEd(all);
  return { outcome, asked: askedFor(requests) };
}
const shelf = async (course = 9001) => {
  const found = await readEdShelf(database, course);
  if (!found) throw new Error('Nothing is saved');
  return found;
};
const many = (count: number, more: Partial<MadeUpLesson> = {}) =>
  Array.from({ length: count }, (_, n) => ({ id: n + 1, ...more }));

test('each sync reads the lists, and a lesson only when it is new, changed or a week old', async () => {
  const lessons = { 9001: many(2), 9002: many(0) };
  const first = await read({ lessons });
  expect(first).toEqual({
    outcome: 'done',
    asked: ['list 9001', 'list 9002', 1, 2],
  });
  expect((await shelf()).slides.get(2)?.slides).toMatchObject([
    { id: 1, kind: 'text', html: '<p>Made up.</p>' },
  ]);
  expect((await read({ lessons })).asked).toEqual(['list 9001', 'list 9002']);
  const changed = { 9001: [{ id: 1 }, { id: 2, last_viewed_slide_id: 1 }] };
  expect((await read({ lessons: changed })).asked).toEqual([
    'list 9001',
    'list 9002',
    2,
  ]);
  clock += 7 * DAY;
  expect((await read({ lessons: changed })).asked).toEqual([
    'list 9001',
    'list 9002',
    1,
    2,
  ]);
});

test('when Ed refuses the lists, no lesson is asked for until the next sync', async () => {
  const lessons = { 9001: many(2), 9002: many(0) };
  const refused = await read({
    lessons,
    lessonsInstead: (request) =>
      request.ed === 'lessons' && request.courseId === 9002
        ? TOO_MANY
        : undefined,
  });
  expect(refused.asked).toEqual(['list 9001', 'list 9002']);
  expect((await read({ lessons })).asked).toEqual([
    'list 9001',
    'list 9002',
    1,
    2,
  ]);
});

test('announcements come first, and the lessons after them', async () => {
  const { requests, parts: all } = parts({ lessons: { 9001: many(1) } });
  await syncEd(all);
  expect(requests.map(({ ed }) => ed)).toEqual([
    'account',
    'staffThreads',
    'staffThreads',
    'lessons',
    'lessons',
    'lesson',
  ]);
});

test('a timed lesson is never asked for, nor one that is not released, in a sync or by a press', async () => {
  const lessons = {
    9001: [
      { id: 1, is_timed: true, timer_duration: 45 },
      { id: 2, state: 'scheduled' },
      { id: 3, openable: false },
      // Ed does not say it clearly.
      { id: 4, is_timed: undefined },
      { id: 5, is_timed: null },
      { id: 6 },
    ],
  };
  expect((await read({ lessons })).asked).toEqual([
    'list 9001',
    'list 9002',
    6,
  ]);
  const { requests, parts: all } = parts({ lessons });
  for (const id of [1, 2, 3, 4, 5, 99])
    await expect(readLesson(all, 9001, id)).rejects.toThrow('no lesson');
  expect(requests).toEqual([]);
});

test('“too many requests” in the middle of 115 lessons stops Ed, and the next sync goes on there', async () => {
  const lessons = {
    9001: many(60),
    9002: many(55).map(({ id }) => ({ id: id + 60 })),
  };
  const first = await read({
    lessons,
    lessonsInstead: ({ ed }, n) =>
      ed === 'lesson' && n >= 40 ? TOO_MANY : undefined,
  });
  // The one that was refused is the last request.
  expect(first.asked).toEqual([
    'list 9001',
    'list 9002',
    ...many(41).map(({ id }) => id),
  ]);
  // The announcements were read, so Ed itself is up to date.
  expect(first.outcome).toBe('done');
  expect((await shelf()).slides.size).toBe(40);
  expect(lessonsNotRead(await shelf())).toEqual([]);
  const second = await read({ lessons });
  expect(second.asked).toHaveLength(2 + 75);
  expect(second.asked.slice(2, 4)).toEqual([41, 42]);
  expect((await read({ lessons })).asked).toHaveLength(2);
});

test('a run ends itself before the browser does, and the next goes on', async () => {
  const lessons = { 9001: many(6) };
  const slow = await read({ lessons }, () => {
    clock += MINUTE - 1;
  });
  expect(slow.asked).toEqual(['list 9001', 'list 9002']);
  const next = await read({ lessons }, ({ ed }) => {
    if (ed === 'lesson') clock += MINUTE;
  });
  expect(next.asked).toEqual(['list 9001', 'list 9002', 1, 2, 3, 4]);
  expect((await read({ lessons })).asked).toEqual([
    'list 9001',
    'list 9002',
    5,
    6,
  ]);
});

test('a sign-in that ends in the middle is said, and what was read stays', async () => {
  const lessons = { 9001: many(3) };
  const { outcome, asked } = await read({
    lessons,
    lessonsInstead: ({ ed }, n) =>
      ed === 'lesson' && n >= 1 ? SIGNED_OUT : undefined,
  });
  expect(outcome).toBe('signedOut');
  expect(asked).toEqual(['list 9001', 'list 9002', 1, 2]);
  expect(token).toBeUndefined();
  expect((await readEdSyncState(database)).lastTry?.outcome).toBe('signedOut');
  expect([...(await shelf()).slides.keys()]).toEqual([1]);
  token = TOKEN;
  expect((await read({ lessons })).asked).toEqual([
    'list 9001',
    'list 9002',
    2,
    3,
  ]);
});

test('one lesson that cannot be read is tried twice, leaves the others alone, and is named after three syncs', async () => {
  const made: MadeUpEd = {
    lessons: { 9001: many(3) },
    lessonsInstead: (request) =>
      request.ed === 'lesson' && request.lessonId === 2 ? REFUSED : undefined,
  };
  const { outcome, asked } = await read(made);
  expect(outcome).toBe('done');
  expect(asked).toEqual(['list 9001', 'list 9002', 1, 2, 3, 2]);
  expect(lessonsNotRead(await shelf())).toEqual([]);
  await read(made);
  await read(made);
  expect(lessonsNotRead(await shelf()).map(({ id }) => id)).toEqual([2]);
  await read({ lessons: { 9001: many(3) } });
  expect(lessonsNotRead(await shelf())).toEqual([]);
});

test('a list that cannot be read keeps what is saved, says so, and leaves the other course alone', async () => {
  const lessons = { 9001: many(1), 9002: [{ id: 8 }] };
  await read({ lessons });
  const before = await shelf();
  const { outcome, asked } = await read({
    lessons: { 9001: many(2), 9002: [{ id: 8 }, { id: 9 }] },
    lessonsInstead: (request) =>
      request.ed === 'lessons' && request.courseId === 9001
        ? REFUSED
        : undefined,
  });
  expect(outcome).toBe('done');
  expect(asked).toEqual(['list 9001', 'list 9002', 'list 9001', 9]);
  const { list } = await shelf();
  expect(list).toEqual({ ...before.list, missed: { times: 1 } });
  // One that never came is told apart from one that is empty.
  await database.lessons.clear();
  await read({ lessonsInstead: () => REFUSED });
  expect((await shelf()).list).toEqual({
    id: 'ed:9001',
    modules: [],
    lessons: [],
    missed: { times: 1 },
  });
});

test('Ed that falls silent is left after three requests, and no lesson is blamed', async () => {
  const { asked } = await read({
    lessons: { 9001: many(9) },
    lessonsInstead: ({ ed }) => (ed === 'lesson' ? NONE : undefined),
  });
  expect(asked).toEqual(['list 9001', 'list 9002', 1, 2, 3]);
  expect((await shelf()).slides.size).toBe(0);
});

test('without the network nothing more is asked', async () => {
  const { asked } = await read(
    {
      lessons: { 9001: many(9) },
      lessonsInstead: ({ ed }) => (ed === 'lesson' ? NONE : undefined),
    },
    ({ ed }) => {
      if (ed === 'lesson') online = false;
    },
  );
  expect(asked).toEqual(['list 9001', 'list 9002', 1]);
});

test('lessons switched off are an empty list, and one that is suddenly empty is doubted', async () => {
  await read({ lessons: { 9001: many(1) } });
  expect((await shelf(9002)).list).toMatchObject({
    lessons: [],
    readAt: clock,
  });
  await read({});
  expect((await shelf()).list.lessons).toMatchObject([{ id: 1 }]);
  expect((await shelf()).list.lessons[0]).not.toHaveProperty('gone');
  clock += DAY;
  await read({});
  expect((await shelf()).list.lessons).toMatchObject([{ id: 1, gone: true }]);
  expect((await shelf()).slides.has(1)).toBe(true);
});

describe('a completed unit', () => {
  const lessons = { 9001: many(2), 9002: [{ id: 8 }] };

  test('is not asked for in a sync, also when it is completed during it', async () => {
    const { asked } = await read({ lessons }, async (request) => {
      if (request.ed === 'lesson' && request.lessonId === 1)
        await moveAnyUnit(database, 'ed:9001', 'completed', pointInTime(clock));
    });
    expect(asked).toEqual(['list 9001', 'list 9002', 1, 8]);
    expect((await read({ lessons })).asked).toEqual(['list 9002']);
  });

  test('is read alone on a press, which says when something is missing', async () => {
    await read({});
    await moveAnyUnit(database, 'ed:9001', 'completed', pointInTime(clock));
    const alone = async (made: MadeUpEd) => {
      const { requests, parts: all } = parts(made);
      return {
        outcome: await syncEdUnit(all, 9001),
        asked: askedFor(requests),
      };
    };
    expect(await alone({ lessons })).toEqual({
      outcome: 'done',
      asked: ['list 9001', 1, 2],
    });
    clock += 8 * DAY;
    const { outcome } = await alone({
      lessons,
      lessonsInstead: ({ ed }) => (ed === 'lesson' ? TOO_MANY : undefined),
    });
    expect(outcome).toBe('tooMany');
  });
});

describe('a lesson that the student opens', () => {
  test('is read at once, after a look at who is signed in', async () => {
    await read({ lessons: { 9001: many(2) } });
    const slides = [{ id: 1, status: 'completed' }, { id: 2 }];
    const { requests, parts: all } = parts({
      lessons: { 9001: [{ id: 1 }, { id: 2, slides }] },
    });
    expect(await readLesson(all, 9001, 2)).toBe('done');
    expect(requests).toEqual([
      { ed: 'account', token: TOKEN },
      { ed: 'lesson', token: TOKEN, lessonId: 2 },
    ]);
    expect((await shelf()).slides.get(2)?.slides).toMatchObject([
      { id: 1, done: true },
      { id: 2, done: false },
    ]);
  });

  test('is not read for another account, without a sign-in or without a network', async () => {
    const lessons = { 9001: many(1) };
    await read({ lessons });
    const other = parts({ lessons, userId: 71 });
    expect(await readLesson(other.parts, 9001, 1)).toBe('otherAccount');
    expect(askedFor(other.requests)).toEqual([]);
    const { requests, parts: all } = parts({ lessons });
    token = undefined;
    expect(await readLesson(all, 9001, 1)).toBe('signedOut');
    online = false;
    expect(await readLesson(all, 9001, 1)).toBe('offline');
    expect(requests).toEqual([]);
  });

  test('that became a timed one meanwhile is not kept', async () => {
    await read({ lessons: { 9001: many(1) } });
    const before = await shelf();
    const { parts: all } = parts({
      lessonsInstead: () => lessonAnswer({ id: 1, is_timed: true }),
    });
    expect(await readLesson(all, 9001, 1)).toBe('changed');
    expect(await shelf()).toEqual(before);
  });
});

describe('quizzes', () => {
  /** One lesson for each, with its quiz on slide 100, 101, … */
  const withQuiz = (id: number, more: Partial<MadeUpLesson> = {}) => ({
    id,
    slides: [
      { id },
      { id: 99 + id, type: 'quiz', questions: [{ id: 1, said: [1] }] },
    ],
    ...more,
  });
  const LISTS = ['list 9001', 'list 9002'];
  const both = (slide: number) => [`questions ${slide}`, `answers ${slide}`];

  test('come last in a sync, and again only when the lesson or slide stands differently', async () => {
    const lessons = { 9001: [withQuiz(1), withQuiz(2)] };
    const first = await read({ lessons });
    expect(first).toEqual({
      outcome: 'done',
      asked: [...LISTS, 1, 2, ...both(100), ...both(101)],
    });
    expect((await shelf()).quizzes.get(100)).toMatchObject({
      unit: 'ed:9001',
      questions: [{ id: 1, answer: [1], right: true }],
    });
    expect(JSON.stringify(await database.quizzes.toArray())).not.toContain(
      SOLUTION,
    );
    expect((await read({ lessons })).asked).toEqual(LISTS);
    // Looked at again on Ed, but nothing in it is done.
    const seen = { first_viewed_at: '2026-10-01T09:00:00+10:00' };
    const begun = { 9001: [withQuiz(1, seen), withQuiz(2)] };
    await read({ lessons: begun });
    const moved = {
      9001: [withQuiz(1, { ...seen, last_viewed_slide_id: 1 }), withQuiz(2)],
    };
    expect((await read({ lessons: moved })).asked).toEqual([...LISTS, 1]);
    const done = {
      9001: [withQuiz(1, { ...seen, status: 'completed' }), withQuiz(2)],
    };
    expect((await read({ lessons: done })).asked).toEqual([
      ...LISTS,
      1,
      ...both(100),
    ]);
  });

  test('of a timed lesson or one with limited attempts are never asked for, in a sync or by a press', async () => {
    const lessons = {
      9001: [
        withQuiz(1, { attempts: 1, attempts_remaining: 1, kind: 'attempt' }),
        withQuiz(2, { is_timed: true }),
      ],
    };
    expect((await read({ lessons })).asked).toEqual([...LISTS, 1]);
    const { requests, parts: all } = parts({ lessons });
    expect(await readLesson(all, 9001, 1)).toBe('done');
    await expect(readLesson(all, 9001, 2)).rejects.toThrow();
    expect(askedFor(requests)).toEqual([1]);
  });

  test('“too many requests” in the middle of 115 stops Ed, and the next sync goes on there', async () => {
    const lessons = { 9001: many(115).map(({ id }) => withQuiz(id)) };
    const first = await read({
      lessons,
      lessonsInstead: ({ ed }, n) =>
        ed === 'answers' && n >= 30 ? TOO_MANY : undefined,
    });
    expect(first.asked.slice(-2)).toEqual(both(130));
    expect(first.outcome).toBe('done');
    // Without its answers the last one was not read.
    expect((await shelf()).quizzes.size).toBe(30);
    const second = await read({ lessons });
    expect(second.asked).toHaveLength(2 + 2 * 85);
    expect(second.asked.slice(2, 4)).toEqual(both(130));
    expect((await read({ lessons })).asked).toEqual(LISTS);
  });

  test('after “too many requests” for a lesson or for one of them, no other is asked for', async () => {
    const two = {
      id: 1,
      slides: [withQuiz(1), withQuiz(2)].map(({ slides }) => slides[1]),
    } as MadeUpLesson;
    const lessons = { 9001: [two, { id: 3 }] };
    const refusing = (what: EdRequest['ed'], from = 0): MadeUpEd => ({
      lessons,
      lessonsInstead: ({ ed }, n) =>
        ed === what && n >= from ? TOO_MANY : undefined,
    });
    const first = await read(refusing('lesson', 1));
    expect(first.asked).toEqual([...LISTS, 1, 3]);
    const { requests, parts: all } = parts(refusing('questions'));
    expect(await readLesson(all, 9001, 1)).toBe('done');
    expect(askedFor(requests)).toEqual([1, 'questions 100']);
  });

  test('one that Ed refuses is tried twice and noted, and leaves the lesson and the others alone', async () => {
    const lessons = { 9001: [withQuiz(1), withQuiz(2)] };
    const made: MadeUpEd = {
      lessons,
      lessonsInstead: (request) =>
        request.ed === 'questions' && request.slideId === 100
          ? REFUSED
          : undefined,
    };
    expect((await read(made)).asked).toEqual([
      ...LISTS,
      1,
      2,
      'questions 100',
      ...both(101),
      'questions 100',
    ]);
    const { quizzes, slides } = await shelf();
    expect(quizzes.get(100)).toEqual({
      id: 100,
      unit: 'ed:9001',
      questions: [],
      missed: { times: 1 },
    });
    expect(quizzes.get(101)?.readAt).toBeDefined();
    expect(slides.get(1)).not.toHaveProperty('missed');
  });

  test('are read with the lesson that the student opens, and a failed one does not fail the lesson', async () => {
    const lessons = { 9001: [withQuiz(1)] };
    await read({ lessons });
    const again = parts({ lessons });
    expect(await readLesson(again.parts, 9001, 1)).toBe('done');
    expect(askedFor(again.requests)).toEqual([1, ...both(100)]);
    const before = await shelf();
    const { parts: all } = parts({
      lessons,
      lessonsInstead: ({ ed }) => (ed === 'answers' ? REFUSED : undefined),
    });
    expect(await readLesson(all, 9001, 1)).toBe('done');
    expect((await shelf()).quizzes.get(100)).toEqual({
      ...before.quizzes.get(100),
      missed: { times: 1 },
    });
  });

  test('another account reads and keeps nothing', async () => {
    const lessons = { 9001: [withQuiz(1)] };
    await read({ lessons: { 9001: [] } });
    const { asked } = await read({ lessons, userId: 71 });
    expect(asked).toEqual([]);
    expect(await database.quizzes.count()).toBe(0);
  });
});

describe('code tasks', () => {
  const withTask = (id: number, more: Partial<MadeUpLesson> = {}) => ({
    id,
    slides: [{ id }, { id: 99 + id, type: 'code', challenge_id: 7 + id }],
    ...more,
  });
  const LISTS = ['list 9001', 'list 9002'];

  test('come last in a sync, again only when something changed, and keep nothing of the solution', async () => {
    const lessons = { 9001: [withTask(1), withTask(2)] };
    const submissions = {
      8: [{ status: 'passed', feedback: { content: 'Good' } }],
    };
    expect(await read({ lessons, submissions })).toEqual({
      outcome: 'done',
      asked: [...LISTS, 1, 2, 'submissions 8', 'task 8', 'submissions 9'],
    });
    const { tasks } = await shelf();
    expect(tasks.get(100)?.last).toMatchObject({
      state: 'passed',
      feedback: '<p>Good</p>',
    });
    expect(tasks.get(101)?.readAt).toBeDefined();
    expect(tasks.get(101)).not.toHaveProperty('last');
    expect(JSON.stringify(await database.tasks.toArray())).not.toContain(
      SOLUTION,
    );
    expect((await read({ lessons, submissions })).asked).toEqual(LISTS);
  });

  test('of a timed lesson or one with limited attempts are never asked for', async () => {
    const lessons = {
      9001: [
        withTask(1, { attempts: 1, attempts_remaining: 1 }),
        withTask(2, { is_timed: true }),
      ],
    };
    expect((await read({ lessons })).asked).toEqual([...LISTS, 1]);
  });

  test('one that Ed refuses is noted and tried again, and leaves the rest alone', async () => {
    const lessons = { 9001: [withTask(1)] };
    const refused = { ed: 'submissions' };
    const made: MadeUpEd = {
      lessons,
      lessonsInstead: ({ ed }) => (ed === refused.ed ? REFUSED : undefined),
    };
    expect((await read(made)).asked).toEqual([
      ...LISTS,
      1,
      'submissions 8',
      'submissions 8',
    ]);
    const { tasks, quizzes, slides } = await shelf();
    expect(tasks.get(100)).toEqual({
      id: 100,
      unit: 'ed:9001',
      missed: { times: 1 },
    });
    expect(quizzes.size).toBe(0);
    expect(slides.get(1)).not.toHaveProperty('missed');
    expect((await read({ lessons })).asked).toContain('submissions 8');
  });

  test('are read with the lesson that the student opens', async () => {
    const lessons = { 9001: [withTask(1)] };
    await read({ lessons });
    const again = parts({ lessons, submissions: { 8: [{}] } });
    expect(await readLesson(again.parts, 9001, 1)).toBe('done');
    expect(askedFor(again.requests)).toEqual([1, 'submissions 8']);
    expect((await shelf()).tasks.get(100)?.last?.state).toBe('submitted');
  });
});

test('the page of a unit gets its lessons, also when it is only on Ed', async () => {
  await read({
    lessonsInstead: ({ ed }) =>
      ed === 'lessons' ? lessonsAnswer(many(1)) : undefined,
    lessons: { 9001: many(1) },
  });
  const page = await readUnit(database, 'ed:9002');
  expect(page?.ed?.list.lessons.map(({ id }) => id)).toEqual([1]);
  expect(page).not.toHaveProperty('material');
});

describe('the dates of lessons (P-32)', () => {
  const inDays = (days: number) =>
    new Date(clock + days * DAY).toISOString().replace('.000Z', 'Z');
  const lists = async () => (await readOverview(database)).lists;

  test('cost no request more, and a mark is not sent, holds, and ends with a date', async () => {
    const without = { 9001: many(1), 9002: many(0) };
    await read({ lessons: without });
    clock += MINUTE;
    await markDone(database, 'ed:1', true, pointInTime(clock));
    expect((await read({ lessons: without })).asked).toEqual([
      'list 9001',
      'list 9002',
    ]);
    expect(await database.ticks.count()).toBe(1);
    const dated = { ...without, 9001: many(1, { due_at: inDays(3) }) };
    expect((await read({ lessons: dated })).asked).toEqual([
      'list 9001',
      'list 9002',
    ]);
    expect((await lists())?.dated).toMatchObject([{ id: 'ed:1' }]);
    const done = {
      ...without,
      9001: many(1, { due_at: inDays(3), status: 'completed' }),
    };
    await read({ lessons: done });
    expect((await lists())?.dated).toEqual([]);
    expect((await lists())?.done).toMatchObject([
      { id: 'ed:1', progress: 'complete' },
    ]);
  });

  test('a list that Ed refuses is named until it is read again', async () => {
    const lessons = { 9001: many(1, { due_at: inDays(3) }), 9002: many(0) };
    await read({ lessons });
    const unread = async () =>
      (await readOverview(database)).unread.map(({ onEd }) => onEd);
    expect(await unread()).toEqual([]);
    await read({
      lessons,
      lessonsInstead: (request) =>
        request.ed === 'lessons' && request.courseId === 9001
          ? REFUSED
          : undefined,
    });
    expect(await unread()).toEqual([9001]);
    expect((await lists())?.dated).toHaveLength(1);
    await read({ lessons });
    expect(await unread()).toEqual([]);
  });
});
