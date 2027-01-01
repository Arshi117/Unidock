import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { Answer, MoodleRequest } from '../connectors/gate';
import { createMoodle } from '../connectors/moodle';
import {
  COURSES,
  callAnswer,
  callFailure,
  essay,
  essayWork,
  type MadeUpActivity,
  type MadeUpEvent,
  type MadeUpMoodle,
  madeUpGate,
  noGradePage,
  outage,
  quiz,
  quizWork,
} from '../connectors/moodle.fixture';
import { inBoxes } from '../core/boxes';
import { dueSoon } from '../core/schedule';
import { pointInTime } from '../core/time';
import type { Group } from '../core/units';
import { type Database, openDatabase } from '../store/database';
import { readUnit } from '../store/material';
import { readOverview } from '../store/moodle';
import { changeSetting } from '../store/settings';
import { markDone } from '../store/ticks';
import { moveUnit } from '../store/units';
import { sync as runSync } from './run';

let database: Database;
beforeEach(async () => {
  await Dexie.delete('unidock');
  database = await openDatabase();
});
afterEach(() => database.close());

const signedIn: MadeUpMoodle = {
  userId: 7,
  courses: Object.values(COURSES),
  events: [essay, quiz, outage],
};

let clock = Date.UTC(2026, 10, 15);
async function sync(moodle: MadeUpMoodle, online = true) {
  clock += 60_000;
  const { gate, requests } = madeUpGate(moodle);
  const outcome = await runSync({
    moodle: createMoodle(gate),
    database,
    now: () => new Date(clock),
    online: () => online,
  });
  return { outcome, requests };
}
/** What each list shows, with its first date. */
async function shown() {
  const { lists } = await readOverview(database);
  return Object.fromEntries(
    Object.entries(lists ?? {})
      .filter(([, rows]) => rows.length > 0)
      .map(([name, rows]) => [
        name,
        rows.map(
          (row) =>
            `${row.unit} ${row.name}${row.dates.length > 1 ? ' (two dates)' : ''}${row.gone ? ' (gone)' : ''}`,
        ),
      ]),
  );
}

const BOTH = { dated: ['ABC1234 Essay', 'XYZ2001/XYZ5001 Quiz 1'] };

test('a sync reads account, units, twelve months and the lists that have something in them', async () => {
  const { outcome, requests } = await sync(signedIn);
  expect(outcome).toBe('done');
  expect(await shown()).toEqual(BOTH);
  const asked = requests.map((r) =>
    'page' in r
      ? r.page
      : 'list' in r
        ? `${r.list} ${r.unitId}`
        : 'call' in r
          ? r.call
          : 'weekOf' in r
            ? `week ${r.week} of ${r.weekOf}`
            : 'forum',
  );
  expect(asked.slice(0, 14)).toEqual([
    'dashboard',
    'core_course_get_enrolled_courses_by_timeline_classification',
    ...Array(12).fill('core_calendar_get_calendar_monthly_view'),
  ]);
  // Three units with their marks, two of them with one kind of work, then the
  // two with a unit code for their announcements, then the weeks of those with
  // something in them. Which of two requests at the same time comes first does
  // not matter.
  expect(asked.slice(14).sort()).toEqual([
    'assign 101',
    ...Array(5).fill('core_courseformat_get_state'),
    'dashboard',
    'dashboard',
    'grades 101',
    'grades 102',
    'grades 103',
    'quiz 102',
    'week 1 of 101',
    'week 1 of 102',
  ]);
  const months = requests.flatMap((r) =>
    'call' in r && r.args.year ? [`${r.args.year}-${r.args.month}`] : [],
  );
  expect([months[0], months.at(-1)]).toEqual(['2026-6', '2027-5']);
});

test.each<[string, Partial<MadeUpMoodle>, string]>([
  ['signed out', { userId: 0 }, 'signedOut'],
  ['offline', { instead: () => ({ kind: 'none' }) }, 'unreachable'],
  [
    'signed out half way',
    {
      instead: (r) =>
        'call' in r && r.args.month === 11
          ? callFailure('servicerequireslogin')
          : undefined,
    },
    'signedOut',
  ],
  [
    'one month of the calendar altered',
    {
      instead: (r): Answer | undefined =>
        'call' in r && r.args.month === 2
          ? { kind: 'text', status: 200, text: '[{}]' }
          : undefined,
    },
    'changed',
  ],
  ['a calendar that is suddenly empty', { events: [] }, 'changed'],
  [
    'a unit list that is suddenly empty',
    { courses: [], events: [] },
    'changed',
  ],
])(
  '%s: the list stays as it was and the reason is kept',
  async (_, change, reason) => {
    await sync(signedIn);
    const before = await readOverview(database);
    const { outcome } = await sync({ ...signedIn, ...change });
    expect(outcome).toBe(reason);
    expect(await readOverview(database)).toEqual({
      ...before,
      lastTry: { at: clock, outcome: reason },
    });
  },
);

test('no more than two requests are under way at a time', async () => {
  const { gate } = madeUpGate(signedIn);
  let now = 0;
  let most = 0;
  await runSync({
    moodle: createMoodle(async (request) => {
      now += 1;
      most = Math.max(most, now);
      await new Promise((resolve) => setTimeout(resolve, 1));
      now -= 1;
      return gate(request);
    }),
    database,
    now: () => new Date(clock),
    online: () => true,
  });
  expect(most).toBe(2);
});

const listOf =
  (unitId: number, answer: Answer): NonNullable<MadeUpMoodle['instead']> =>
  (request) =>
    'list' in request && request.unitId === unitId ? answer : undefined;
const FAULT: Answer = { kind: 'text', status: 500, text: '' };

test.each<[string, Answer]>([
  ['altered', { kind: 'text', status: 200, text: '<html></html>' }],
  ['closed to the student', { kind: 'redirect' }],
  ['broken', FAULT],
])(
  'one unit’s list is %s: it is named, its deadline is doubted, the rest is right',
  async (_, answer) => {
    await sync(signedIn);
    const { outcome } = await sync({
      ...signedIn,
      instead: listOf(101, answer),
    });
    expect(outcome).toBe('done');
    expect(await shown()).toEqual({
      check: ['ABC1234 Essay'],
      dated: ['XYZ2001/XYZ5001 Quiz 1'],
    });
    expect((await readOverview(database)).unread).toEqual([
      {
        unit: 'ABC1234',
        path: '/course/view.php?id=101',
        complete: false,
        items: [
          {
            id: 'moodle:1011',
            name: 'Essay',
            path: '/mod/assign/view.php?id=1011',
          },
        ],
      },
    ]);

    await sync(signedIn);
    expect(await shown()).toEqual(BOTH);
    expect((await readOverview(database)).unread).toEqual([]);
  },
);

test.each<[string, NonNullable<MadeUpMoodle['instead']>, string]>([
  [
    'every list page is broken',
    (request) => ('list' in request ? FAULT : undefined),
    'unreachable',
  ],
  [
    'signed out before the last unit',
    (request) =>
      'call' in request && request.args.courseid === 103
        ? callFailure('servicerequireslogin')
        : undefined,
    'signedOut',
  ],
])('%s: nothing saved changes', async (_, instead, reason) => {
  await sync(signedIn);
  const before = await readOverview(database);
  const events = [{ ...essay, timestart: Number(essay.timestart) + 60 }, quiz];
  const { outcome } = await sync({ ...signedIn, events, instead });
  expect(outcome).toBe(reason);
  expect(await readOverview(database)).toEqual({
    ...before,
    lastTry: { at: clock, outcome: reason },
  });
});

test('what was handed in is under done, and stays there when a unit cannot be read', async () => {
  const activities = [
    { ...essayWork, state: 'Submitted for grading' },
    { ...quizWork, completion: 1 as const },
  ];
  await sync({ ...signedIn, activities });
  const done = { done: ['XYZ2001/XYZ5001 Quiz 1', 'ABC1234 Essay'] };
  expect(await shown()).toEqual(done);
  await sync({ ...signedIn, activities, instead: listOf(101, FAULT) });
  expect(await shown()).toEqual(done);
  // Taken back on Moodle, it is open again.
  await sync(signedIn);
  expect(await shown()).toEqual(BOTH);
});

test('other kinds are done when Moodle ticks them', async () => {
  const module: MadeUpActivity = {
    unitId: 103,
    cmid: 31,
    module: 'scorm',
    name: 'Safety',
    completion: 1,
  };
  const event = {
    ...essay,
    id: 31,
    activityname: 'Safety',
    modulename: 'scorm',
    eventtype: 'close',
    url: 'https://learning.monash.edu/mod/scorm/view.php?id=31',
    course: COURSES.lounge,
  };
  const events = [event, quiz, essay];
  const activities = (completion: 0 | 1) => [
    essayWork,
    quizWork,
    { ...module, completion },
  ];
  await sync({ ...signedIn, events, activities: activities(0) });
  expect((await shown()).done).toBeUndefined();
  await sync({ ...signedIn, events, activities: activities(1) });
  expect((await shown()).done).toEqual(['Sailors’ lounge Safety']);
  // The page itself stands under Student support, and the units do not.
  expect((await readOverview(database)).otherPages).toEqual([
    { id: 103, name: 'Sailors’ lounge' },
  ]);
});

test('one that only the lists know is there, even far outside the months read', async () => {
  const far = {
    ...essayWork,
    cmid: 1012,
    name: 'Thesis',
    written: 'Monday, 6 November 2028, 11:55 PM',
  };
  await sync({ ...signedIn, activities: [essayWork, quizWork, far] });
  expect(await shown()).toEqual({ dated: [...BOTH.dated, 'ABC1234 Thesis'] });
});

test('the two sources disagree: both dates are shown and doubted', async () => {
  const later = { ...essayWork, written: 'Monday, 9 November 2026, 11:55 PM' };
  await sync({ ...signedIn, activities: [later, quizWork] });
  expect(await shown()).toEqual({
    check: ['ABC1234 Essay (two dates)'],
    dated: ['XYZ2001/XYZ5001 Quiz 1'],
  });
});

test('a unit that suddenly has no work is doubted once, then believed', async () => {
  await sync(signedIn);
  const without = { ...signedIn, events: [quiz], activities: [quizWork] };
  await sync(without);
  expect(await shown()).toEqual({
    check: ['ABC1234 Essay'],
    dated: ['XYZ2001/XYZ5001 Quiz 1'],
  });
  await sync(without);
  expect(await shown()).toEqual({
    dated: ['ABC1234 Essay (gone)', 'XYZ2001/XYZ5001 Quiz 1'],
  });
});

test('the zone of the account is kept for the page', async () => {
  await sync(signedIn);
  expect((await readOverview(database)).timeZone).toBe('Australia/Melbourne');
});

test('another place chosen changes no point in time that is saved (D-11)', async () => {
  await sync(signedIn);
  const before = await database.dates.toArray();
  expect(before.length).toBeGreaterThan(0);
  await database.dates.clear();
  await database.sites.clear();
  await changeSetting(database, { name: 'zone', value: 'Asia/Kuala_Lumpur' });
  await sync(signedIn);
  const saved = await database.dates.toArray();
  const points = (dates: typeof saved) => dates.map(({ id, at }) => [id, at]);
  expect(points(saved)).toEqual(points(before));
  expect((await readOverview(database)).timeZone).toBe('Australia/Melbourne');
});

test('a new student with an empty calendar gets empty lists, not a failure', async () => {
  const { outcome } = await sync({ ...signedIn, courses: [], events: [] });
  expect(outcome).toBe('done');
  expect(await shown()).toEqual({});
  expect((await readOverview(database)).lists).toBeDefined();
});

test('another account: nothing more is asked, nothing is saved, what is saved is hidden', async () => {
  await sync(signedIn);
  const { outcome, requests } = await sync({
    userId: 8,
    courses: [{ id: 500, fullname: 'Other', shortname: 'QQQ1111' }],
    events: [{ ...essay, id: 90, activityname: 'Not yours' }],
  });
  expect(outcome).toBe('otherAccount');
  expect(requests).toHaveLength(1);
  expect(await readOverview(database)).toEqual({
    hidden: true,
    hiddenBy: 'moodle',
    ed: {},
    unread: [],
    lastTry: { at: clock, outcome: 'otherAccount' },
  });

  // Signing out does not bring it back; the first account does (P-17).
  await sync({ ...signedIn, userId: 0 });
  expect(await shown()).toEqual({});
  await sync(signedIn);
  expect(await shown()).toEqual(BOTH);
});

test('a deadline that leaves both sources stays and says so; a moved one moves', async () => {
  const report = { ...essayWork, cmid: 1012, name: 'Report' };
  await sync({ ...signedIn, activities: [essayWork, report, quizWork] });
  await sync({ ...signedIn, events: [quiz], activities: [report, quizWork] });
  expect(await shown()).toEqual({
    dated: ['ABC1234 Essay (gone)', 'ABC1234 Report', 'XYZ2001/XYZ5001 Quiz 1'],
  });

  const moved = { ...essay, id: 77, timestart: Number(quiz.timestart) + 60 };
  await sync({
    ...signedIn,
    events: [quiz, moved],
    activities: [
      { ...essayWork, written: 'Friday, 20 November 2026, 12:01 PM' },
      quizWork,
    ],
  });
  expect((await shown()).dated).toEqual([
    'ABC1234 Report (gone)',
    'XYZ2001/XYZ5001 Quiz 1',
    'ABC1234 Essay',
  ]);
});

describe('a sync that is interrupted', () => {
  /** Runs until the given number of requests, then the browser stops it. */
  async function stoppedAfter(requests: number, moodle: MadeUpMoodle) {
    const { gate } = madeUpGate(moodle);
    let made = 0;
    const stop = new Promise<'stopped'>((resolve) => {
      runSync({
        moodle: createMoodle((request) => {
          made += 1;
          if (made > requests) {
            resolve('stopped');
            return new Promise(() => {});
          }
          return gate(request);
        }),
        database,
        now: () => new Date(clock),
        online: () => true,
      });
    });
    expect(await stop).toBe('stopped');
    // What was under way is saved by then.
    await new Promise((resolve) => setTimeout(resolve, 20));
  }

  test('shows nothing half done, and goes on where it was', async () => {
    await sync(signedIn);
    const before = await readOverview(database);
    const later = { ...signedIn, activities: [quizWork], events: [quiz] };
    clock += 60_000;
    const began = clock;
    await stoppedAfter(10, later);
    expect(await readOverview(database)).toEqual({ ...before, running: began });

    const { outcome, requests } = await sync(later);
    expect(outcome).toBe('done');
    // Account and units again or not, but no month a second time.
    const months = requests.filter((r) => 'call' in r && r.args.year);
    expect(requests.some((r) => 'page' in r)).toBe(true);
    expect(months.length).toBeGreaterThan(0);
    expect(months.length).toBeLessThan(8);
    const after = await readOverview(database);
    // The data is as old as its first request.
    expect(after.lastRead?.at).toBe(began);
    expect(after.running).toBeUndefined();
    expect(await database.jobs.count()).toBe(0);
  });

  test('starts afresh when that was too long ago', async () => {
    await stoppedAfter(10, signedIn);
    clock += 31 * 60_000;
    const { requests } = await sync(signedIn);
    expect(requests.filter((r) => 'call' in r && r.args.year)).toHaveLength(12);
    expect((await readOverview(database)).lastRead?.at).toBe(clock);
  });

  test('goes on only for the same account', async () => {
    await sync(signedIn);
    await stoppedAfter(10, signedIn);
    const { outcome, requests } = await sync({ ...signedIn, userId: 8 });
    expect(outcome).toBe('otherAccount');
    expect(requests).toHaveLength(1);
    expect(await database.jobs.count()).toBe(0);
  });

  test('ends itself before the browser does, and the rest comes next', async () => {
    const { gate } = madeUpGate(signedIn);
    const slow = () =>
      runSync({
        moodle: createMoodle((request) => {
          clock += 20_000;
          return gate(request);
        }),
        database,
        now: () => new Date(clock),
        online: () => true,
      });
    expect(await slow()).toBe('paused');
    expect((await readOverview(database)).lists).toBeUndefined();
    // The deadlines are there before the announcements are read.
    expect(await slow()).toBe('paused');
    expect(await shown()).toEqual(BOTH);
    expect(await slow()).toBe('done');
    expect(await shown()).toEqual(BOTH);
  });
});

describe('the check after a sync', () => {
  /** Answers wrongly the first time only. */
  const once = (
    pick: (request: MoodleRequest) => boolean,
    answer: Answer,
  ): NonNullable<MadeUpMoodle['instead']> => {
    let left = 1;
    return (request) => {
      if (!pick(request) || left === 0) return undefined;
      left -= 1;
      return answer;
    };
  };

  test.each<[string, (request: MoodleRequest) => boolean, Answer]>([
    ['a list that failed', (r) => 'list' in r, FAULT],
    ['a list in a new form', (r) => 'list' in r, callAnswer({})],
    [
      'a month cut off',
      (r) => 'call' in r && r.args.month === 11,
      callAnswer({ weeks: [] }),
    ],
  ])('%s is fetched once more, and nobody notices', async (_, pick, answer) => {
    const { outcome } = await sync({
      ...signedIn,
      instead: once(pick, answer),
    });
    expect(outcome).toBe('done');
    expect(await shown()).toEqual(BOTH);
    expect((await readOverview(database)).unread).toEqual([]);
  });

  test('a calendar that stays empty is doubted for a day, then believed', async () => {
    await sync(signedIn);
    const empty = { ...signedIn, events: [] };
    expect((await sync(empty)).outcome).toBe('changed');
    clock += 23 * 60 * 60_000;
    expect((await sync(empty)).outcome).toBe('changed');
    clock += 60 * 60_000;
    expect((await sync(empty)).outcome).toBe('done');
    // The lists still know both, so nothing is gone.
    expect(await shown()).toEqual(BOTH);
  });

  test('entries that come back end the doubt', async () => {
    await sync(signedIn);
    const empty = { ...signedIn, events: [] };
    await sync(empty);
    await sync(signedIn);
    clock += 25 * 60 * 60_000;
    expect((await sync(empty)).outcome).toBe('changed');
  });
});

test('too many requests: Unidock stops at once and changes nothing', async () => {
  await sync(signedIn);
  const before = await readOverview(database);
  const { outcome, requests } = await sync({
    ...signedIn,
    instead: (r) =>
      'call' in r && r.args.year
        ? { kind: 'text', status: 429, text: '' }
        : undefined,
  });
  expect(outcome).toBe('tooMany');
  // Account, units and the two that were under way.
  expect(requests).toHaveLength(4);
  expect((await readOverview(database)).lists).toEqual(before.lists);
});

test('Moodle does not answer: it is not asked for everything', async () => {
  await sync(signedIn);
  const { outcome, requests } = await sync({
    ...signedIn,
    instead: (r) => ('call' in r && r.args.year ? { kind: 'none' } : undefined),
  });
  expect(outcome).toBe('unreachable');
  expect(requests.length).toBeLessThan(8);
});

test('without a network nothing is asked, and the data stays', async () => {
  await sync(signedIn);
  const { outcome, requests } = await sync(signedIn, false);
  expect(outcome).toBe('offline');
  expect(requests).toEqual([]);
  expect(await shown()).toEqual(BOTH);
});

test('the key of the session is never saved', async () => {
  await sync(signedIn);
  const { gate } = madeUpGate(signedIn);
  let saved = '';
  await runSync({
    moodle: createMoodle(async (request) => {
      for (const table of database.tables)
        saved += JSON.stringify(await table.toArray());
      return gate(request);
    }),
    database,
    now: () => new Date(clock),
    online: () => true,
  });
  expect(saved).toContain('unit:101');
  expect(saved).not.toContain('madeUpKey1');
});

describe('work with a mark', () => {
  const knots: MadeUpEvent = {
    ...essay,
    id: 4,
    activityname: 'Knots',
    modulename: 'scorm',
    url: 'https://learning.monash.edu/mod/scorm/view.php?id=1031',
    eventtype: 'close',
  };
  const knotsWork = (mark?: string): MadeUpActivity => ({
    unitId: 101,
    cmid: 1031,
    module: 'scorm',
    name: 'Knots',
    ...(mark ? { mark } : {}),
  });
  const withMark = (mark?: string): MadeUpMoodle => ({
    ...signedIn,
    events: [knots],
    activities: [knotsWork(mark)],
  });
  const DUE = Number(knots.timestart) * 1000;
  const MINUTE = 60_000;
  /** Where the package stands at a time, by what is saved. */
  const box = async (at: number) => {
    const { lists } = await readOverview(database);
    if (!lists) return undefined;
    const { next, overdue, done } = inBoxes(lists, pointInTime(at), 'UTC');
    return next
      ? 'next'
      : overdue.length > 0
        ? 'overdue'
        : done.length > 0
          ? done[0]?.progress
          : 'nowhere';
  };

  test('is done a minute after its deadline, not a minute before', async () => {
    await sync(withMark('87.65'));
    expect(await box(DUE - MINUTE)).toBe('next');
    expect(await box(DUE + MINUTE)).toBe('marked');
    // The mark itself is with the grades only, never with the deadlines.
    for (const table of database.tables) {
      const saved = JSON.stringify(await table.toArray());
      if (table.name === 'grades') expect(saved).toContain('87.65');
      else expect(saved).not.toContain('87.65');
      if (table.name === 'items') expect(saved).toContain('"marked":true');
    }
  });

  test('stays overdue with 0, a letter or no mark', async () => {
    for (const mark of ['0.00', 'N', undefined]) {
      await sync(withMark(mark));
      expect(await box(DUE + MINUTE)).toBe('overdue');
    }
  });

  test('stays done when the grade page cannot be read, and nothing is reported', async () => {
    await sync(withMark('87.65'));
    const noPage: MadeUpMoodle = {
      ...withMark('87.65'),
      instead: (request) =>
        'list' in request && request.list === 'grades' ? FAULT : undefined,
    };
    for (let n = 0; n < 2; n += 1) {
      expect((await sync(noPage)).outcome).toBe('done');
      expect(await box(DUE + MINUTE)).toBe('marked');
      expect((await readOverview(database)).unread).toEqual([]);
    }
  });

  test('is overdue again when the teacher takes the mark back', async () => {
    await sync(withMark('87.65'));
    await sync(withMark());
    expect(await box(DUE + MINUTE)).toBe('overdue');
  });
});

describe('the grades of a unit', () => {
  const essayMarked: MadeUpActivity = { ...essayWork, mark: '62.00' };
  const graded = (activities: MadeUpActivity[] = [essayMarked, quizWork]) => ({
    ...signedIn,
    activities,
  });
  const instead = (answer: Answer): MadeUpMoodle => ({
    ...graded(),
    instead: (request) =>
      'list' in request && request.list === 'grades' && request.unitId === 101
        ? answer
        : undefined,
  });
  const page = async () =>
    (await readUnit(database, 'moodle:101'))?.grades ?? null;
  const ESSAY = { name: 'Essay', mark: '62.00', points: 62, max: 100 };

  test('are on its page after a sync, each unit with its own', async () => {
    await sync(graded());
    expect(await page()).toMatchObject({ readAt: clock, items: [ESSAY] });
    expect((await readUnit(database, 'moodle:102'))?.grades).toMatchObject({
      items: [{ name: 'Quiz 1' }],
    });
  });

  test.each<[string, Answer]>([
    ['broken', FAULT],
    ['changed', { kind: 'text', status: 200, text: '<html></html>' }],
    ['closed', { kind: 'redirect' }],
    ['gone', noGradePage()],
  ])('stay with their time when the page is %s', async (_, answer) => {
    await sync(graded());
    const readAt = clock;
    expect((await sync(instead(answer))).outcome).toBe('done');
    expect(await page()).toMatchObject({
      readAt,
      items: [ESSAY],
      unread: true,
    });
    await sync(graded());
    expect(await page()).not.toHaveProperty('unread');
  });

  test('never read and no such page are two things', async () => {
    await sync(instead(FAULT));
    expect(await page()).toEqual({
      id: 'moodle:101',
      items: [],
      unread: true,
    });
    await sync(instead(noGradePage()));
    expect(await page()).toEqual({
      id: 'moodle:101',
      readAt: clock,
      items: [],
      noPage: true,
    });
  });

  test('a mark that is taken back is gone with the next sync', async () => {
    await sync(graded());
    await sync(graded([essayWork, quizWork]));
    expect((await page())?.items[0]).not.toHaveProperty('mark');
  });

  test('those of a completed unit stay as they are', async () => {
    await sync(graded());
    await moveUnit(database, 'moodle:101', 'completed', pointInTime(clock));
    const before = await page();
    await sync(graded([{ ...essayMarked, mark: '99.00' }, quizWork]));
    expect(await page()).toEqual(before);
  });

  test('another account sees none, and none of its own are mixed in', async () => {
    await sync(graded());
    const before = await database.grades.toArray();
    await sync({ ...graded([{ ...essayMarked, mark: '9.00' }]), userId: 8 });
    expect(await page()).toBeNull();
    expect(await database.grades.toArray()).toEqual(before);
  });
});

describe('a group selection, which Moodle does not track', () => {
  const event: MadeUpEvent = {
    ...essay,
    id: 5,
    activityname: 'Group',
    modulename: 'choicegroup',
    url: 'https://learning.monash.edu/mod/choicegroup/view.php?id=1041',
    eventtype: 'close',
  };
  const work: MadeUpActivity = {
    unitId: 101,
    cmid: 1041,
    module: 'choicegroup',
    name: 'Group',
  };
  const usual: MadeUpMoodle = {
    ...signedIn,
    events: [event],
    activities: [work],
  };
  const press = (done: boolean) =>
    markDone(database, 'moodle:1041', done, pointInTime(clock));

  test('marked done it stays so after the next sync, until that is undone', async () => {
    await sync(usual);
    expect(await shown()).toEqual({ dated: ['ABC1234 Group'] });
    await press(true);
    expect(await shown()).toEqual({ done: ['ABC1234 Group'] });
    clock += 60_000;
    const { outcome } = await sync(usual);
    expect(outcome).toBe('done');
    expect(await shown()).toEqual({ done: ['ABC1234 Group'] });
    await press(false);
    expect(await shown()).toEqual({ dated: ['ABC1234 Group'] });
  });

  test('stays so when the unit’s contents cannot be read', async () => {
    await sync(usual);
    await press(true);
    clock += 60_000;
    const { outcome } = await sync({
      ...usual,
      instead: (request) =>
        'call' in request &&
        request.call === 'core_courseformat_get_state' &&
        request.args.courseid === 101
          ? { kind: 'text', status: 200, text: '[{}]' }
          : undefined,
    });
    expect(outcome).toBe('done');
    expect(await shown()).toEqual({ done: ['ABC1234 Group'] });
  });

  test('when Moodle begins to track it, Moodle’s word counts', async () => {
    await sync(usual);
    await press(true);
    clock += 60_000;
    await sync({ ...usual, activities: [{ ...work, completion: 0 }] });
    expect(await shown()).toEqual({ dated: ['ABC1234 Group'] });
  });
});

test('a quiz that Moodle does not track stays done after the next sync, until its deadline is moved', async () => {
  const { completion: _none, ...untracked } = quizWork;
  const past = 'Friday, 2 October 2026, 11:55 PM';
  const withQuiz = (written: string): MadeUpMoodle => ({
    ...signedIn,
    events: [outage],
    activities: [{ ...untracked, written }],
  });
  clock = Date.parse('2026-10-05T00:00:00Z');
  await sync(withQuiz(past));
  await markDone(database, 'moodle:1021', true, pointInTime(clock));
  clock += 60_000;
  expect((await sync(withQuiz(past))).outcome).toBe('done');
  expect(await shown()).toEqual({ done: ['XYZ2001/XYZ5001 Quiz 1'] });
  await sync(withQuiz('Friday, 9 October 2026, 11:55 PM'));
  expect(await shown()).toEqual({ dated: ['XYZ2001/XYZ5001 Quiz 1'] });
});

describe('a deadline that is moved', () => {
  const HOUR = 60 * 60_000;
  const WAS = Date.parse('2026-11-06T12:55:00Z');
  const moved: MadeUpMoodle = {
    ...signedIn,
    events: [{ ...essay, timestart: WAS / 1000 + 3 * 24 * 3600 }, quiz, outage],
    activities: [
      { ...essayWork, written: 'Monday, 9 November 2026, 11:55 PM' },
      quizWork,
    ],
  };
  const both: MadeUpMoodle = { ...moved, activities: [essayWork, quizWork] };
  const changes = async () => {
    const { lists } = await readOverview(database);
    return Object.fromEntries(
      Object.values(lists ?? {})
        .flat()
        .flatMap((row) =>
          row.changedFrom ? [[row.name, row.changedFrom]] : [],
        ),
    );
  };
  const OLD = { Essay: WAS };

  test('says for seven days which date it had', async () => {
    await sync(signedIn);
    expect(await changes()).toEqual({});
    await sync(moved);
    expect(await changes()).toEqual(OLD);
    // Later syncs find nothing new and keep it.
    clock += 6 * 24 * HOUR;
    await sync(moved);
    expect(await changes()).toEqual(OLD);
    clock += 25 * HOUR;
    await sync(moved);
    expect(await changes()).toEqual({});
  });

  test('is not called moved while two places disagree', async () => {
    await sync(signedIn);
    await sync(both);
    expect(await shown()).toMatchObject({
      check: ['ABC1234 Essay (two dates)'],
    });
    expect(await changes()).toEqual({});
  });
});

describe('a completed unit', () => {
  beforeEach(() => {
    clock = Date.UTC(2026, 10, 15);
  });
  const move = (unitId: number, to: Group) =>
    moveUnit(database, `moodle:${unitId}`, to, pointInTime(clock));
  const asksFor = (requests: MoodleRequest[], unitId: number) =>
    requests.some(
      (r) =>
        ('list' in r && r.unitId === unitId) ||
        ('call' in r && r.args.courseid === unitId),
    );
  const number = async () =>
    dueSoon(await readOverview(database), pointInTime(clock));
  const saved = async () => ({
    unit: await database.units.get(101),
    item: await database.items.get('moodle:1011'),
    dates: await database.dates.where({ id: 'list:1011' }).toArray(),
  });

  test('is not asked for, leaves every list, and keeps what is saved', async () => {
    await sync(signedIn);
    const before = await saved();
    await move(101, 'completed');
    expect(await shown()).toEqual({ dated: ['XYZ2001/XYZ5001 Quiz 1'] });

    const { outcome, requests } = await sync(signedIn);
    expect(outcome).toBe('done');
    expect(asksFor(requests, 101)).toBe(false);
    expect(asksFor(requests, 102)).toBe(true);
    expect(await shown()).toEqual({ dated: ['XYZ2001/XYZ5001 Quiz 1'] });
    expect((await readOverview(database)).unread).toEqual([]);
    expect(await saved()).toEqual(before);
    expect((await readOverview(database)).units?.completed).toMatchObject([
      { code: 'ABC1234', updated: before.unit?.lists?.at },
    ]);
  });

  test('is not "suddenly empty", neither its lists nor its calendar', async () => {
    const onlyBoats = {
      ...signedIn,
      courses: [COURSES.boats],
      events: [essay],
      activities: [essayWork],
    };
    await sync(onlyBoats);
    await move(101, 'completed');
    // The last unit is completed and its deadline is gone from the calendar.
    expect((await sync({ ...onlyBoats, events: [] })).outcome).toBe('done');
    expect(await shown()).toEqual({});
    expect(await number()).toBe(0);
  });

  test('does not hide that the other units are suddenly missing', async () => {
    await sync(signedIn);
    await move(101, 'completed');
    await sync(signedIn);
    const { outcome } = await sync({ ...signedIn, courses: [] });
    expect(outcome).toBe('changed');
    expect(await shown()).toEqual({ dated: ['XYZ2001/XYZ5001 Quiz 1'] });
  });

  test('moved back, is not known until it is read, then all is there again', async () => {
    await sync(signedIn);
    await move(101, 'completed');
    await sync(signedIn);
    expect(await number()).toBe(1);

    clock += 1000;
    await move(101, 'semester');
    expect(await number()).toBeUndefined();
    expect(await shown()).toMatchObject({ check: ['ABC1234 Essay'] });
    // Without an answer it stays so.
    await sync({ ...signedIn, instead: () => ({ kind: 'none' }) });
    expect(await number()).toBeUndefined();

    const { requests } = await sync(signedIn);
    expect(asksFor(requests, 101)).toBe(true);
    expect(await shown()).toEqual(BOTH);
    expect((await readOverview(database)).unread).toEqual([]);
  });

  test('moved back and suddenly without work, is doubted like any other', async () => {
    await sync(signedIn);
    await move(101, 'completed');
    await sync(signedIn);
    clock += 1000;
    await move(101, 'semester');
    await sync({ ...signedIn, events: [quiz], activities: [quizWork] });
    expect(await shown()).toMatchObject({ check: ['ABC1234 Essay'] });
  });

  /** A sync during which the student moves a unit, at the picked request. */
  async function syncMoving(
    to: Group,
    pick: (request: MoodleRequest) => boolean,
  ) {
    clock += 60_000;
    const { gate, requests } = madeUpGate(signedIn);
    let left = 1;
    const outcome = await runSync({
      moodle: createMoodle(async (request) => {
        if (left > 0 && pick(request)) {
          left -= 1;
          clock += 1000;
          await move(101, to);
        }
        return gate(request);
      }),
      database,
      now: () => new Date(clock),
      online: () => true,
    });
    return { outcome, requests };
  }

  test('moved back during a sync, is read by a second one at once', async () => {
    const activities = [
      { ...essayWork, state: 'Submitted for grading' },
      quizWork,
    ];
    await sync({ ...signedIn, activities });
    await move(101, 'completed');
    await sync(signedIn);
    const inLastUnit = (r: MoodleRequest) =>
      'call' in r && r.args.courseid === 103;
    const { outcome, requests } = await syncMoving('semester', inLastUnit);
    expect(outcome).toBe('done');
    // Twice for the deadlines, and once for the announcements.
    expect(requests.filter((r) => 'page' in r)).toHaveLength(3);
    expect(asksFor(requests, 101)).toBe(true);
    expect(await shown()).toEqual(BOTH);
  });

  test('completed during a sync, is not asked for any more', async () => {
    await sync(signedIn);
    const firstMonth = (r: MoodleRequest) => 'call' in r && 'year' in r.args;
    const { outcome, requests } = await syncMoving('completed', firstMonth);
    expect(outcome).toBe('done');
    expect(asksFor(requests, 101)).toBe(false);
    expect(await shown()).toEqual({ dated: ['XYZ2001/XYZ5001 Quiz 1'] });
  });

  test('stays completed for the same account after another one was seen', async () => {
    await sync(signedIn);
    await move(101, 'completed');
    await sync({ ...signedIn, userId: 8 });
    expect((await readOverview(database)).units).toBeUndefined();
    expect((await readOverview(database)).otherPages).toBeUndefined();
    await sync(signedIn);
    expect(await shown()).toEqual({ dated: ['XYZ2001/XYZ5001 Quiz 1'] });
  });
});
